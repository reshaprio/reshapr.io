---
verification:
  product: reShapr
  version: 1.3.0
  date: 2026-12-09
description: Find the canonical reShapr API, CLI, Kubernetes, and Helm interfaces without duplicating their owner documentation.
---

# Product Interfaces

Use this hub to find the canonical contract or implementation for each reShapr interface. The linked owner repositories carry exhaustive and frequently changing details; this site provides orientation and bounded examples.

## Stability conventions

- **Current contract** links point to the owner tag used by this edition of the documentation.
- **Release-specific usage** should point to a Git tag or release matching the version used by an executable guide.
- **Generated contracts** remain owned by their source repository and should not be copied into this site.

## Control plane APIs

The [`reshapr`](https://github.com/reshaprio/reshapr) repository owns the control plane contracts.

| Interface | Purpose | Current contract |
|---|---|---|
| Public API | Manage Services, artifacts, Configuration Plans, Expositions, Secrets, Gateway Groups, and API tokens | [Public OpenAPI](https://github.com/reshaprio/reshapr/blob/1.3.0/reshapr-public-openapi.yaml) |
| Administration API | Manage users, organizations, memberships, quotas, and service accounts | [Admin OpenAPI](https://github.com/reshaprio/reshapr/blob/1.3.0/reshapr-admin-ctrl-openapi.yaml), [organization guide](../how-to-guides/administration/organizations-and-memberships.md), and [quota guide](../how-to-guides/administration/organization-quotas.md) |
| Authentication API | Authenticate users and establish CLI or browser sessions | [Authentication OpenAPI](https://github.com/reshaprio/reshapr/blob/1.3.0/reshapr-authentication-openapi.yaml) |

All three contracts above declare API version `1.1` (`info.version`) and use the OpenAPI `3.0.2` format. This is the contract version, not the reShapr runtime version.

For an AsyncAPI import, the [1.3 public contract](https://github.com/reshaprio/reshapr/blob/1.3.0/reshapr-public-openapi.yaml) returns Service type `ASYNC` and main Artifact type `ASYNC_API_SPEC`. These are control-plane values, not MCP method names; clients discover delivery modes at the Gateway.

## MCP interface

- **[MCP Compatibility](../explanations/mcp-compatibility.md)** explains session-based and stateless negotiation, state, response dialects, and elicitation.
- **[MCP Support Matrix](./mcp-support.md)** lists implemented methods by dialect, including 1.3.0's AsyncAPI event delivery methods.
- **[MCP implementation](https://github.com/reshaprio/reshapr/tree/1.3.0/proxy/src/main/java/io/reshapr/proxy/mcp)** is the current owner for Gateway protocol behavior.
- **[Official MCP specification](https://modelcontextprotocol.io/specification/)** owns the protocol beyond reShapr's implementation boundary.

## Command-line interfaces

- **[CLI reference](./cli-commands.md)** provides the user-facing command index and bounded examples on this site.
- **[Artifact import guide](../how-to-guides/import-api-artifacts.md)** applies the Web UI and CLI to OpenAPI, GraphQL, and Protobuf sources.
- **[CLI source](https://github.com/reshaprio/reshapr/tree/1.3.0/cli)** is the current owner for registered commands and embedded help.
- **[Admin CLI guide](https://github.com/reshaprio/reshapr/blob/1.3.0/cli/ADMIN_CLI.md)** owns exhaustive administration workflows.
- **[Organization and membership guide](../how-to-guides/administration/organizations-and-memberships.md)** covers organization creation, ownership, and user access.
- **[Organization quota guide](../how-to-guides/administration/organization-quotas.md)** applies the Web UI, CLI, and administration API to one bounded governance task.

Use `reshapr --help` or `reshapr <command> --help` for the command set installed on your machine.

## Kubernetes APIs

- **[Kubernetes APIs and Controllers](./kubernetes-apis.md)** orients readers across the operator, admission webhook, and ten custom resources.
- **[Controllers documentation](https://github.com/reshaprio/reshapr-controllers/tree/0.0.5/documentation)** owns installation and per-resource references.
- **[Generated CRD schemas](https://github.com/reshaprio/reshapr-controllers/tree/0.0.5/deploy/crd)** are the current Kubernetes contracts.

## Helm interfaces

- **[Helm Charts Overview](./helm-charts.md)** helps readers choose among the four reShapr charts.
- **[Helm charts repository](https://github.com/reshaprio/reshapr-helm-charts)** owns chart documentation, commands, and values.
- **[Helm releases](https://github.com/reshaprio/reshapr-helm-charts/releases)** provide immutable versions for executable deployment procedures.

Consult each chart's `README.md`, `COMMANDS.md`, and `values.yaml` in the owner repository rather than relying on copied option tables.