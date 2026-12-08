---
description: Choose among the four reShapr Helm charts and continue with their canonical installation and values documentation.
release_review:
  runtime: 1.2.1
  controllers: 0.0.5
  charts: 0.0.18
  date: 2026-12-08
  scope: four published OCI chart installations, running image pins, CRDs, local TLS and ServiceMonitor port mismatch
---

# Helm Charts Overview

reShapr components are packaged as four independently versioned Helm charts. This page describes chart release `0.0.18`; the [`reshapr-helm-charts`](https://github.com/reshaprio/reshapr-helm-charts) repository owns installation commands, values, and release artifacts.

## Prerequisites

The current charts declare Kubernetes 1.25 or later and require Helm 3.8 or later for OCI support. Installing the controllers also requires cluster-level permissions for CRDs and RBAC.

Web UI ingress TLS can use an existing `kubernetes.io/tls` Secret; it does not require cert-manager. The admission controller's default certificate provider does require cert-manager. The controllers chart also supports OpenShift service certificates and a caller-provided serving certificate.

## Choose a chart

| Chart | Role | Typical placement | Canonical documentation |
|---|---|---|---|
| `reshapr-control-plane` | Control plane API and configuration management | Core platform namespace | [README](https://github.com/reshaprio/reshapr-helm-charts/blob/main/control-plane/README.md) and [commands](https://github.com/reshaprio/reshapr-helm-charts/blob/main/control-plane/COMMANDS.md) |
| `reshapr-proxy` | MCP server and data plane | Dedicated proxy namespace or close to workloads | [README](https://github.com/reshaprio/reshapr-helm-charts/blob/main/proxy/README.md) and [commands](https://github.com/reshaprio/reshapr-helm-charts/blob/main/proxy/COMMANDS.md) |
| `reshapr-web-ui` | Administration dashboard | Platform namespace, connected to the control plane | [README](https://github.com/reshaprio/reshapr-helm-charts/blob/main/web-ui/README.md) and [commands](https://github.com/reshaprio/reshapr-helm-charts/blob/main/web-ui/COMMANDS.md) |
| `reshapr-controllers` | Kubernetes operator and admission webhook | `reshapr-system` by default | [README](https://github.com/reshaprio/reshapr-helm-charts/blob/main/controllers/README.md) and [commands](https://github.com/reshaprio/reshapr-helm-charts/blob/main/controllers/COMMANDS.md) |

## Topology choices

### Core platform

Install the control-plane chart as the platform anchor. It can provision PostgreSQL and the Web UI as optional subcharts, or connect to separately managed instances. Add one or more proxy releases for MCP traffic.

### Standalone components

Install the proxy or Web UI chart independently when their lifecycle, namespace, or scaling must remain separate from the control plane. Both still require connectivity to a running control plane.

### Kubernetes-native management

Install the controllers chart to manage reShapr resources through Kubernetes APIs or inject proxy sidecars through the admission webhook. The operator and admission controller are enabled together by default and can be selected independently.

See **[Kubernetes APIs and Controllers](./kubernetes-apis.md)** before choosing this path.

## Development and production values

Each chart directory owns its `values.yaml`, `values-dev.yaml`, and `values-production.yaml`. Use those files as the current source for image tags, resources, replicas, ingress, security contexts, and component-specific settings:

- [Control plane values](https://github.com/reshaprio/reshapr-helm-charts/blob/main/control-plane/values.yaml)
- [Proxy values](https://github.com/reshaprio/reshapr-helm-charts/blob/main/proxy/values.yaml)
- [Web UI values](https://github.com/reshaprio/reshapr-helm-charts/blob/main/web-ui/values.yaml)
- [Controllers values](https://github.com/reshaprio/reshapr-helm-charts/blob/main/controllers/values.yaml)

For a reproducible installation, select an immutable version from the [Helm chart releases](https://github.com/reshaprio/reshapr-helm-charts/releases) and use documentation and values from the same tag.

Charts `0.0.18` retain the control-plane `encryptionKey.activeKeyId` and `encryptionKey.keys.<kid>` values required for AES-256-GCM key rotation. They retain `encryptionKey.value` and `encryptionKey.key` only for decrypting legacy AES/ECB values during migration. The Web UI chart sets `BODY_SIZE_LIMIT` to `12M` and allows an explicit override through `extraEnv`.

Controllers chart `0.0.18` packages all ten controllers `0.0.5` CRDs, including `Skills` and `ToolsOutputFilters`. Explicitly apply all ten CRDs when [upgrading](../how-to-guides/operations/upgrade-and-rotate.md). Pin both controller image tags to `0.0.5`: the chart defaults still select `nightly`.

## Runtime tuning and logs

Use [Runtime environment variables](./environment-variables.md) for proxy and control-plane settings, including Code Mode guardrails and backend/discovery payload limits. Use [Logging](./logging.md) for component categories and sensitive-data warnings, and [Troubleshooting](../how-to-guides/operations/troubleshoot.md#enable-debug-logs-temporarily) for rollout commands.

Chart `0.0.18` exposes `extraEnv` (proxy), `ctrl.extraEnv` (control plane), `operator.extraEnv`, and `admissionController.extraEnv`. User-supplied lists replace defaults: preserve existing telemetry entries, especially the proxy's `QUARKUS_OTEL_SDK_DISABLED=true` when telemetry is disabled.

## Limits

- Chart versions are not necessarily identical across all four components; verify each selected release.
- The controllers chart version does not identify the running controller image or the complete set of CRDs.
- Helm does not remove CRDs when the controllers chart is uninstalled. Deleting CRDs manually also deletes their custom resources across namespaces.
- In proxy chart `0.0.18`, the ServiceMonitor selects `http`, but the Service port is named `http2`. [Correct the monitor port](../how-to-guides/operations/observe-and-audit.md#verify-proxy-metrics) before relying on scrape results.
- This overview does not duplicate the complete values schema or installation commands. Review the selected chart's owner documentation before deployment.

## Next step

- Use **[Deploy reShapr on Kubernetes for Production](../how-to-guides/deploy-kubernetes-production.md)** to install all four charts with production-oriented settings.
- Use **[Product Interfaces](./interfaces.md)** to find API and CLI contracts.
- Use **[Kubernetes APIs and Controllers](./kubernetes-apis.md)** to choose CRDs or sidecar injection.
