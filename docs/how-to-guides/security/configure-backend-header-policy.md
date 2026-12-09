---
verification:
  product: reShapr
  version: 1.3.0
  date: 2026-12-09
description: Control which MCP request headers the reShapr proxy forwards to HTTP and gRPC backends, including explicit allow, deny, and rename rules.
---

# Configure Backend Request Header Policy

Use a request header policy when an HTTP or gRPC backend needs selected MCP client headers, such as a trace identifier, while other client-supplied headers must be removed or renamed. For gRPC calls, surviving headers become call metadata. The policy applies at the proxy-to-backend boundary; it does not authorize an MCP operation or replace backend authorization.

This guide shows the CLI and Kubernetes forms of the same policy, then verifies the headers observed by a test backend. Use only one ownership path for a given Configuration Plan.

## Prerequisites

You need:

- reShapr and its CLI;
- for the Kubernetes path, controllers `0.0.5`;
- an imported REST, GraphQL, or gRPC Service;
- for the CLI example, an OAuth issuer and JWKS endpoint; for the Kubernetes example, an isolated test gateway and backend reachable only inside the lab;
- a test backend operation that returns or records received request headers;
- an Exposition for the Configuration Plan;
- `curl` and `jq`.

Set the identifiers used by the CLI example:

```bash
export SERVICE_ID='<service-id>'
export BACKEND_ENDPOINT='https://echo-api.example.com'
export AUTHORIZATION_SERVER='https://idp.example.com'
export JWKS_URI='https://idp.example.com/.well-known/jwks.json'
```

## Choose the request rules

Request rules are case-insensitive and have three roles:

- When `allow` is nonempty, only listed headers survive filtering. An explicit entry can re-enable the normally protected `Authorization` or `Cookie` header;
- `deny` removes additional headers;
- `rename` moves a forwarded source header to another name after filtering. With a nonempty `allow` list, include the source name in that list.

The proxy always removes transport and internal headers before applying these rules:

```text
Host, Connection, Keep-Alive, Proxy-Authenticate, Proxy-Authorization,
TE, Trailer, Transfer-Encoding, Upgrade, Content-Length, X-Reshapr-Key,
MCP-Session-Id, MCP-Protocol-Version, Mcp-Method, Mcp-Name
```

An `allow` rule cannot restore one of those headers. Without an explicit `allow`, the proxy also removes `Authorization` and `Cookie`. To pass a client credential under another backend header, prefer an explicit rename such as `X-Backend-Authorization` to `Authorization` rather than forwarding every client header.



## Configure the policy with the CLI

Create an OAuth-protected Configuration Plan and pass the request rules as one JSON object:

```bash
export CONFIGURATION_PLAN_ID="$(
  reshapr config create-oauth header-policy-check \
    --serviceId "${SERVICE_ID}" \
    --backendEndpoint "${BACKEND_ENDPOINT}" \
    --oauth2AuthorizationServers "[\"${AUTHORIZATION_SERVER}\"]" \
    --oauth2jwksUri "${JWKS_URI}" \
    --requestHeaderPolicy '{
      "allow": ["X-Trace-Id", "X-Backend-Authorization"],
      "deny": ["X-Internal-Only"],
      "rename": ["X-Backend-Authorization:Authorization"]
    }' \
    --output json \
    | jq -er '.id'
)"
```

:::tip Authorization passthrough
The CLI option `--passthrough` is shorthand for a request policy containing `allow: ["Authorization"]`. It forwards the MCP client's `Authorization` header to the backend and is mutually exclusive with `--requestHeaderPolicy`.

Use it only when the backend is intentionally meant to receive the same bearer credential as the MCP endpoint. Otherwise, keep endpoint and backend credentials separate and configure an explicit backend Secret.
:::

Inspect the resulting Plan:

```bash
reshapr config get "${CONFIGURATION_PLAN_ID}" --output json \
  | jq -e '
      .headerPolicy.request.allow == ["X-Trace-Id", "X-Backend-Authorization"]
      and .headerPolicy.request.deny == ["X-Internal-Only"]
      and .headerPolicy.request.rename == [
        {"from":"X-Backend-Authorization","to":"Authorization"}
      ]'
```

## Configure the policy with Kubernetes

For a controller-owned Configuration Plan, express the same rules under `spec.headerPolicy.request`:

```yaml
apiVersion: reshapr.io/v1alpha1
kind: ConfigurationPlan
metadata:
  name: header-policy-check
spec:
  headerPolicy:
    request:
      allow:
        - X-Trace-Id
        - X-Backend-Authorization
      deny:
        - X-Internal-Only
      rename:
        - from: X-Backend-Authorization
          to: Authorization
```

Add this block to the complete Configuration Plan manifest for your test Service and backend. Apply it through the GitOps workflow that owns the Plan, then wait for `READY` and check that `observedGeneration` matches the new generation.

The `0.0.5` CRD does **not** configure inbound JWT issuers, JWKS or scopes. Its `spec.oauth2` credentials apply to the **backend**, not the MCP client. Test this branch through a loopback port-forward to an isolated Exposition without endpoint authentication; do not make that endpoint internet-accessible. If the endpoint must enforce OAuth, use the CLI-owned Plan above instead.

The controller API also reserves `spec.headerPolicy.response`. Response rules are not enforced by the proxy. Do not configure them as a security control.

## Verify the forwarded headers

Set the URL of the Exposition and a read-only Tool backed by the echo service. For the CLI-owned Plan, obtain a valid [endpoint access token](./oauth.md) and include the `Authorization: Bearer` header shown below. For the isolated Kubernetes branch, use the forwarded URL and omit **only** that curl header and the `MCP_ACCESS_TOKEN` export. Keep `X-Backend-Authorization` in both cases: it tests the rename, not endpoint login.

```bash
export MCP_URL='https://<gateway-host>/mcp/<organization>/<exposition-name>'
export TOOL_NAME='<echo-request-headers-tool>'
export MCP_ACCESS_TOKEN='<endpoint-access-token>'
```

Call the Tool with one allowed header, one denied header, and one renamed header:

```bash
jq -n \
  --arg name "${TOOL_NAME}" \
  '{
    jsonrpc: "2.0",
    id: 1,
    method: "tools/call",
    params: {
      name: $name,
      arguments: {},
      _meta: {
        "io.modelcontextprotocol/protocolVersion": "2026-07-28",
        "io.modelcontextprotocol/clientInfo": {
          name: "reshapr-header-policy-check",
          version: "1"
        },
        "io.modelcontextprotocol/clientCapabilities": {}
      }
    }
  }' | \
curl --silent --show-error --fail-with-body \
  --header 'Content-Type: application/json' \
  --header 'Accept: application/json, text/event-stream' \
  --header 'MCP-Protocol-Version: 2026-07-28' \
  --header 'Mcp-Method: tools/call' \
  --header "Mcp-Name: ${TOOL_NAME}" \
  --header "Authorization: Bearer ${MCP_ACCESS_TOKEN}" \
  --header 'X-Trace-Id: trace-policy-check' \
  --header 'X-Internal-Only: must-not-arrive' \
  --header 'X-Backend-Authorization: backend-policy-check' \
  --data @- \
  "${MCP_URL}" | jq '.result'
```

In the backend result or access log, verify all three postconditions:

- `X-Trace-Id` is `trace-policy-check`;
- `X-Internal-Only` is absent;
- `Authorization` is `backend-policy-check`, and `X-Backend-Authorization` is absent.

Also confirm that MCP transport headers such as `MCP-Protocol-Version` did not reach the backend.

## Limits

- For gRPC backends, the same request policy applies before headers become call metadata. The proxy additionally removes `Accept`, `Content-Type`, and `User-Agent`, which the gRPC transport manages.
- Response header rules are reserved but not enforced.
- Explicitly allowing `Authorization` or `Cookie` transfers their security impact to the backend.
- Rename rules express an intentional trust transition and can target a normally denied header such as `Authorization`.
- Header filtering does not restrict which Tools are visible or callable.

## Next step

Use **[Authenticate Backend Calls and Use Elicitation](./backend-auth-and-elicitation.md)** when the backend credential should come from a reShapr Secret instead of an MCP client header. Review **[Configuration Plans and Expositions](../../explanations/configuration-and-exposition.md)** for the wider composition model.

The revision-pinned [header policy engine](https://github.com/reshaprio/reshapr/blob/1.3.0/proxy/src/main/java/io/reshapr/proxy/proxy/HeaderPolicyEngine.java), [gRPC proxy integration](https://github.com/reshaprio/reshapr/blob/1.3.0/proxy/src/main/java/io/reshapr/proxy/proxy/GrpcProxyService.java), [runtime tests](https://github.com/reshaprio/reshapr/blob/1.3.0/proxy/src/test/java/io/reshapr/proxy/proxy/HeaderPolicyEngineTest.java), and [controllers API](https://github.com/reshaprio/reshapr-controllers/blob/0.0.5/api/src/main/java/io/reshapr/kubernetes/api/configurationplan/v1alpha1/HeaderPolicy.java) own the behavior described here.