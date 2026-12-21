---
verification:
  product: reShapr
  version: 1.3.0
  date: 2026-12-09
---

# How It Works

reShapr is an AI translation layer for the APIs you already have. Instead of building an MCP server from scratch, you can use reShapr to instantly translate your existing APIs (REST, gRPC, GraphQL) into AI-native endpoints.

With reShapr, you can create secure MCP servers in seconds, with no MCP server code to write, by connecting the platform to your existing API artifacts.

As of today, reShapr supports ingesting:

- [OpenAPI 3.x specifications](https://spec.openapis.org/oas/latest.html)
- [GraphQL schemas](https://spec.graphql.org/)
- [gRPC](https://grpc.io/docs/what-is-grpc/introduction/) / [Protocol Buffer definitions](https://protobuf.dev/programming-guides/proto3/)
- [AsyncAPI 3.x](../explanations/mcp-events.md) in reShapr 1.3.0: Kafka channels carrying JSON can expose events to read or Tools that publish messages.

## From API artifact to MCP endpoint

An imported API artifact defines a versioned Service and its operations. A Configuration Plan then selects the operations and attached reShapr Artifacts to expose, identifies the backend, and applies endpoint policies. An Exposition assigns that Plan to a Gateway Group. Running proxies register logical Gateways in that group and serve the resulting MCP endpoint.

```mermaid
flowchart LR
	Artifact[API Artifact] --> Service[Versioned Service]
	Service --> PlanA[Configuration Plan A]
	Service --> PlanB[Configuration Plan B]
	PlanA --> ExpositionA[Exposition]
	PlanB --> ExpositionB[Exposition]
	ExpositionA --> Group[Gateway Group]
	ExpositionB --> Group
	Group --> GatewayA[Gateway]
	Group --> GatewayB[Gateway]
	GatewayA --> ProxyA[reShapr proxy]
	GatewayB --> ProxyB[reShapr proxy]
	ProxyA --> Backend[Backend API]
	ProxyB --> Backend
```

One Service can therefore produce multiple MCP surfaces. For example, one Plan can expose a small read-only surface while another includes a business-oriented Custom Tool and an output filter.

**Context Control** applies at two complementary points:

- At configuration time, a Plan selects Service operations and attached Prompts, Resources, Custom Tools, and output filters.
- At call time, the selected filters and output encoding can reduce or reshape a Tool response before it returns to the MCP client.

Once reShapr discovers your services, you configure:

- Security mechanisms
- Exposition options (all operations, read-only operations, etc.)
- Existing backend endpoint targets

Then reShapr exposes your MCP server through the proxies whose registered Gateways are selected by its Exposition.

:::info Core Architecture
reShapr separates configuration management from MCP request execution so that control-plane and proxy placement can follow operational and network requirements.

The platform has two major parts:

- **Control plane**: centralizes exposition configuration and policies.
- **Data plane**: proxies that expose MCP servers and route runtime traffic.
:::

This architecture supports multiple deployment models:

1. **Local development**: control plane and proxy run in one temporary environment.
2. **Centralized**: control plane and proxies run in one managed environment.
3. **Hybrid or split**: control plane and proxies run in different trust domains.
4. **Self-hosted or on-premises**: the organization operates the complete platform and its dependencies.

These names describe runtime topology, not commercial availability or service-level guarantees. See **[Deployment Models and Trust Boundaries](../explanations/deployment-models-trust-boundaries.md)** for the traffic flows and operational responsibilities of each model.

See also:

- **[Why reShapr?](./why-reshapr.md)**
- **[Services and Artifacts](../explanations/services-and-artifacts.md)**
- **[Configuration Plan and Exposition](../explanations/configuration-and-exposition.md)**
- **[Security Capabilities and Limits](../explanations/security-model.md)**
- **[Deploy a Hybrid reShapr Proxy](../how-to-guides/deploy-hybrid-gateway.md)**
