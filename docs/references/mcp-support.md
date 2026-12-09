---
verification:
  product: reShapr
  version: 1.3.0
  date: 2026-12-09
description: Verified matrix of MCP protocol versions, state modes, server methods, elicitation behavior, and response dialects supported by reShapr.
---

# MCP Support Matrix

This reference covers the Gateway at [reShapr 1.3.0](https://github.com/reshaprio/reshapr/releases/tag/1.3.0).

For the reasoning behind the two modes, see **[MCP Compatibility: Session and Stateless Modes](../explanations/mcp-compatibility.md)**. For executable requests, see **[Test an MCP Endpoint](../how-to-guides/test-mcp-endpoint.md)**.

## Protocol versions and modes

| Protocol version | Mode | First request | State on later requests | Result dialect | Backend credential elicitation | Client cache hints |
|---|---|---|---|---|---|---|
| `2024-11-05` | Session-based | `initialize` | `MCP-Session-Id` | Legacy | `URL_ELICITATION_REQUIRED`, bound to the session | No |
| `2025-03-26` | Session-based | `initialize` | `MCP-Session-Id` | Legacy | `URL_ELICITATION_REQUIRED`, bound to the session | No |
| `2025-06-18` | Session-based | `initialize` | `MCP-Session-Id` | Legacy | `URL_ELICITATION_REQUIRED`, bound to the session | No |
| `2025-11-25` | Session-based | `initialize` | `MCP-Session-Id` | Legacy | `URL_ELICITATION_REQUIRED`, bound to the session | No |
| `2026-07-28` | Stateless | `server/discover` | Protocol header and request metadata; no session ID | Modern | `input_required` with `elicitation/create`, bound to authenticated `iss` and `sub` | `ttlMs` and `cacheScope` |

`2026-07-28` is a public protocol version supported by reShapr. Versions not listed here are not accepted merely because they sort after a supported date.

## Implemented server methods

| Area | Method | Session-based versions | Stateless `2026-07-28` | Notes |
|---|---|---:|---:|---|
| Lifecycle | `initialize` | Yes | Removed | Negotiates a historical version and creates a session. Modern requests receive HTTP `404` and JSON-RPC `-32601`. |
| Discovery | `server/discover` | Not the session entry point | Yes | Returns server information, capabilities, and supported versions for stateless clients. |
| Tools | `tools/list` | Yes | Yes | Lists operations selected by the Configuration Plan. |
| Tools | `tools/call` | Yes | Yes | Executes selected Tools, including publishing to Kafka for an AsyncAPI `receive` operation. |
| Prompts | `prompts/list` | Yes | Yes | Lists selected Prompt Artifacts. |
| Prompts | `prompts/get` | Yes | Yes | Resolves a Prompt and its declared arguments. |
| Resources | `resources/list` | Yes | Yes | Lists selected static and templated Resources. |
| Resources | `resources/templates/list` | Yes | Yes | Lists Resource templates. |
| Resources | `resources/read` | Yes | Yes | Reads a static Resource or resolves a Resource template. |
| Skills extension | `skills/list` | Yes | Yes | Lists exposed Skills when a Skills artifact is selected. |
| Skills extension | `skills/get` | Yes | Yes | Returns the manifest for an exposed Skill URI. |
| Skills extension | `resources/directory/read` | Yes | Yes | Lists children of an exposed Skill directory URI. |
| Events extension | `events/list` | No | Yes | Lists exposed event types and their delivery modes on an `ASYNC` Exposition. |
| Events extension | `events/poll` | No | Yes | Reads a bounded batch; retain the returned cursor, including for an empty batch. |
| Events extension | `events/stream` | No | Yes | Opens a server-sent event stream for one event type. |
| Events extension | `events/subscribe` | No | Yes | Registers or refreshes an authenticated, time-limited webhook when webhook delivery is enabled. |
| Events extension | `events/unsubscribe` | No | Yes | Removes the caller's webhook subscription. |
| Resource updates | `subscriptions/listen` | No | Yes | On an `ASYNC` Exposition, listen for updated Resource URIs over SSE; fetch the data with `resources/read`. |

The three Skills methods require exposed [Skills](./skills-specification.md). For an event-driven Service, check `server/discover` for `io.modelcontextprotocol/events`, then inspect `delivery` in `events/list`. See [MCP Events](../explanations/mcp-events.md) for cursors, delivery guarantees and the Resource alternative. Notifications are not additional request methods.

## Declared but unavailable server methods

| Method or area | Session-based versions | Stateless `2026-07-28` | Classification |
|---|---:|---:|---|
| `ping` | Not dispatched | Removed | Declared lifecycle method, not an implemented reShapr server method. |
| `logging/setLevel` | Not dispatched | Removed | Removed from the modern revision and not dispatched for historical sessions. |
| `resources/subscribe` | Not dispatched | Removed | Not an alias for `subscriptions/listen`. |
| `resources/unsubscribe` | Not dispatched | Removed | Not an alias for `events/unsubscribe`. |
| `roots/list` | Not dispatched | Not dispatched | A schema constant does not establish server support. |
| `sampling/createMessage` | Not dispatched | Not dispatched | Sampling is not exposed as a reShapr server capability. |
| Completion | Not dispatched | Not dispatched | An unimplemented surviving modern method returns in-band JSON-RPC `-32601`. |

For a method removed by the `2026-07-28` revision, the Gateway returns HTTP `404` with JSON-RPC `-32601`. For another method that remains valid protocol vocabulary but is not implemented, it returns the ordinary JSON-RPC `-32601` response in HTTP `200`.

## Modern request contract

| Element | Source of truth | Gateway validation |
|---|---|---|
| Protocol version | `params._meta["io.modelcontextprotocol/protocolVersion"]` | Must name one of the five supported versions when the modern envelope is present. |
| `MCP-Protocol-Version` | Mirrors the protocol metadata | If present, it must equal the version in the request body. Non-handshake stateless calls require it to select stateless mode. |
| `Mcp-Method` | Mirrors JSON-RPC `method` | If present, it must equal the body method. |
| `Mcp-Name` | Mirrors `params.name` or `params.uri` | If present, it must equal the Tool, Prompt, or Resource target in the body. |
| `MCP-Session-Id` | Historical session identifier | Do not send it with a stateless request. |

A mirror mismatch returns HTTP `400` with JSON-RPC `-32020`. An unsupported version in a modern envelope returns HTTP `400` with JSON-RPC `-32022` and the supported version list in `error.data`.

## Result dialects

| Result feature | Legacy dialect | Modern `2026-07-28` dialect |
|---|---:|---:|
| Existing payload fields such as `tools`, `prompts`, `resources`, `contents`, or `content` | Yes | Yes |
| `resultType` discriminator | No | Yes, `complete` for completed results |
| `ttlMs` cache hint | No | Yes, when configured for the result |
| `cacheScope` hint | No | Yes, when configured for the result |

Cache hints apply to compatible list and Resource-read results. They communicate client caching policy; they do not enable response caching in the Gateway.

## Elicitation roles

`elicitation/create` in the stateless row is a request produced by the reShapr server for a capable client. It is not a method that an MCP client calls on the reShapr server.

Historical clients receive the implementation-specific `URL_ELICITATION_REQUIRED` error and keep the resulting backend credential associated with their MCP session. Stateless clients receive an `input_required` result and must support the returned URL-mode elicitation request. reShapr binds the completed value to the authenticated issuer and subject, so stateless elicitation requires an OAuth-protected Exposition.

## Transport and endpoint scope

The matrix applies to MCP over Streamable HTTP on all three reShapr endpoint forms:

- the deterministic Exposition identifier endpoint;
- the organization and Exposition-name endpoint;
- the historical organization, Service, and version endpoint.

The historical Service endpoint can advertise the deterministic Exposition endpoint through `X-Reshapr-Preferred-Endpoint`. SSE delivery uses HTTP, not WebSocket.

## Verification sources

- **[McpSchema](https://github.com/reshaprio/reshapr/blob/1.3.0/proxy/src/main/java/io/reshapr/proxy/mcp/McpSchema.java)** and **[McpEventsSchema](https://github.com/reshaprio/reshapr/blob/1.3.0/proxy/src/main/java/io/reshapr/proxy/mcp/events/McpEventsSchema.java)** declare the wire vocabulary.
- **[McpController](https://github.com/reshaprio/reshapr/blob/1.3.0/proxy/src/main/java/io/reshapr/proxy/mcp/McpController.java)** dispatches both unary and streaming requests.
- **[LegacyProtocolDialect](https://github.com/reshaprio/reshapr/blob/1.3.0/proxy/src/main/java/io/reshapr/proxy/mcp/LegacyProtocolDialect.java)** and **[ModernProtocolDialect](https://github.com/reshaprio/reshapr/blob/1.3.0/proxy/src/main/java/io/reshapr/proxy/mcp/ModernProtocolDialect.java)** define version-specific result shapes.
- The **[official MCP specification](https://modelcontextprotocol.io/specification/)** owns the protocol semantics beyond reShapr's implementation boundary.
