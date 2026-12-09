# Release replay: Kubernetes, GitOps, hybrid and observability — 2026-12-09

This report distinguishes live release results from previous evidence. The 2026-12-08 replay is **not** evidence of a 1.3.0 outcome. No public verification metadata was edited.

## Release and isolation

- Fresh Docker-backed Minikube `rr130-dec09-k` (Minikube 1.36.0, Kubernetes 1.33.1), explicit context, private kubeconfig, `--keep-context`, one node. No existing cluster, identity, database, or gateway token reused. The independent application installations use new PostgreSQL storage, RSA and encryption keys, TLS material, bootstrap accounts and CLI homes. Public read-only requests did not include any fixture credential.
- Downloaded OCI chart `0.0.18` manifest digests: control plane `f630a9f4c4adcb3c7ce98a5c5ad7ee6fad5692ceaeff6c777544549cf1b0e76a`; proxy `ad1719e3820915c5b453001872fb0b7b1a9279deb256705af2ec3cd11a15f294`; controllers `fff7ca72e1c84077eff0e8cf166c71a2d09f60f6725496ed5793b69cb47a6b6c`; UI `45db9932afa8012a411b87d9f8e31a31685f7802a161c910d060752686473b40`.
- Runtime image tags `1.3.0`, controller image tags `0.0.5`, published npm CLI `@reshapr/reshapr-cli@1.3.0`; no source builds or `nightly` runtime substitutions.
- Running Pod `imageID` digests (SHA-256): control `b04aed979d9b9ae08c3113e2eabe49a6f5c3153dac2fbe533111e5e7ea84de34`, proxy `61fc5c9544958a556cb2cd721bcbad46f3cc54dca7df5e28773443527e346e81`, UI `e8455c1cde8e7e8fabac6e44835481d39232cddcd5ac28f21e1e90f4323fc4f7`, operator `b06b972e62ff1da22a2ec981b0e6dbe04e442dd6bacd05942cae6699698a67cd`, admission `d3ac691b38c2e7d69816fd342e56ddd05a5f84765fd3c476418d1e703a2e40a5`. Helm `3.19.0`.

## First GitOps-managed endpoint

**Direct apply passed.** Fresh control plane and proxy on the named fixture, `reshapr-system` and `reshapr-proxies`. Logged in using the published CLI over fixture-trusted HTTPS and asserted `info` reported `1.3.0`. Before installing the operator, created a 90-day registration for `reshapr-system:reshapr-controllers-operator`; independent admin-list readback contained exactly one account, with that subject and exactly `["reshapr"]`. Installed released operator only, admission disabled; checked ten CRDs.

Downloaded the three `0.0.5` tutorial samples and independently compared their Git blob IDs with the release. Committed them unchanged to a disposable local remote (`0425fd990036f4dd09624b5663f74d0f93fb3805`, not a project repository). Applied the tracked directory to `default`. Service `open-meteo-api`, ConfigurationPlan `open-meteo-gitops-configurationplan`, and Exposition `open-meteo-gitops-exposition` all reached `READY`, with generation = observed generation = `1`. Transient dependency states cleared on normal retries.

Via loopback-only port-forward and `/mcp/<status.expositionId>`, `server/discover` returned `2026-07-28` and `tools`, `resources`, `prompts`; `tools/list` contained `get_v1_forecast`. `tools/call` returned a real Paris observation (`2026-12-09T12:30`, `11.0 °C`, `interval: 900`). Assertions checked the JSON-RPC result and parsed numeric backend data. Deleted the three CRs in dependency order, uninstalled the charts and removed both namespaces before building the separate Flux environment.

**Flux branch also passed.** Re-created both namespaces, PVC/database, credentials, CLI login, registration and release workloads from scratch. Repeated the exactly-one-account/`["reshapr"]` readback before operator installation. Deployed Flux `2.6.4` source-controller and kustomize-controller and a cluster-local read-only smart HTTP Git server. There was **no direct application** of the sample manifests on this branch. `GitRepository.status.artifact.revision` and `Kustomization.status.lastAppliedRevision` independently matched `main@sha1:0425fd990036f4dd09624b5663f74d0f93fb3805`; both reported Ready. Then independently verified all three reShapr CRs `READY` at `1/1`, discovery/list and a real `get_v1_forecast` on the new Exposition (`12:30`, `11.0 °C`, `interval: 900`). **Page badge justified** for the released tutorial and both reconciliation choices.

## Helm charts overview

**Local topologies passed.** Independently installed the control plane with a separate PostgreSQL 17 StatefulSet and PVC, standalone proxy in another namespace, standalone UI (HTTP 200) and an admission-only controllers release with its default cert-manager provider; its serving certificate reported `Ready`. Checked ready runtime image tags `1.3.0`. In the same dedicated Helm lab, installed an additional independent control-plane release with its own embedded PostgreSQL and UI: Helm `--wait` completed, control plane `/q/health/ready` returned `UP`, and the embedded UI and control-plane deployments were Ready. Uninstalled that release, then all Helm lab releases and namespaces. No managed database, distribution-specific provider, or previous stack was used.

## Hybrid gateway

**Both transport variants passed; full rollback did not.** A separate new PostgreSQL, control plane, administrative login, restricted labels, and dedicated expiring Gateway token were used. Created the `Hybrid production` group, Open-Meteo plan and named Exposition. Tested two successive external Docker gateways, each on the private fixture network with MCP bound only to host loopback:

- Plaintext gRPC via a fixture-only NodePort: readiness `UP`, discovery by both ID and name, `tools/list`, and real Paris forecast.
- TLS gRPC via a separate NGINX GRPC ingress: used a Java trust store containing both ordinary public roots and the fixture CA, no disabled verification. Same readiness, discovery by ID and name, tool list and live Paris forecast (`12:30`, `11.0 °C`).

Removed both clients, deleted the Exposition and revoked the dedicated token; checked the token disappeared from the list. On `1.3.0`, group deletion still returned HTTP 500; the private database retained one Gateway↔group membership. No database surgery. Do not label group cleanup verified. No inter-site WAN, real enterprise CA, or hosted identity was available or needed for the local branch.

## Observe and audit

Independently rebuilt the runtime and proxy, installed Collector Contrib `0.165.0`, two separate OTLP/HTTP receivers, an instrumented HTTP backend and a real Prometheus instance reconciled by Prometheus Operator `0.85.0`. No logs, request headers, tokens or span payloads were exported outside the fixture.

- The guide's three proxy OTLP settings produced actual logs, traces and metrics. The audited call arrived at the audit sink with `log.type=audit`, `event.action=tools/call` and its unique request ID. The application sink contained non-audit records and **zero** audit records. The test read the received records, not just the Collector configuration.
- Lowercase `traceparent` and `baggage` produced the full chain: incoming parent → proxy POST → `ToolCallExecutor.execute` → `ProxyService.doCallBackend` → instrumented backend. Verified the backend's extracted trace ID and baggage against the exported spans. **Additional limitation:** changing only the carrier spelling to `Traceparent` with `curl` kept the trace ID and all four spans, but the backend parent was the original caller, not the backend-client span. The mixed-case case was independently seen with a second HTTP client. Do not infer correct parentage from a shared trace ID or promise case-independent span topology on this release.
- Direct `/q/metrics` returned Prometheus text. With the chart default, Prometheus reported a dropped proxy target advertising port `http2` and zero active proxy targets. Applied the guide's port patch to the ServiceMonitor and observed `up{service="reshapr-proxy"} == 1`. Rollback removed the ServiceMonitor and restored `QUARKUS_OTEL_SDK_DISABLED=true` on the ready deployment. External SIEM, retention, alert delivery and long-term storage were not tested.

## Manage resources with GitOps

**Guide lifecycle passed, including its artifact-collision warning.** Fresh `manage-platform`/`manage-proxies`, PVC and operator account. Re-created Flux's namespace and controllers and used a separate Git working copy, bare remote, Git server and new Flux source/kustomization. Base revision `c189b384c2a2f077408ff624aeeae7db721a6729` produced a working endpoint and real forecast. Git contained only a Secret reference; the Kubernetes Secret was provisioned separately.

- New revision `00795ae00c0cf0a206bafcdea907d0b4c1dc8e8a` enabled audit and request header allow/deny/rename on the **same** remote ConfigurationPlan (generation `2/2`). SecretSource and its individual credential entry reached `READY`. GatewayGroup reached `READY`. Called the updated endpoint again: `12:45`, `11.2 °C` in Paris.
- All five artifact CRs reported `status.state=READY` and the **same** `artifactId`. Remote rows were the original OpenAPI and one `artifact.json`, not five attachments. An earlier fixture revision with primitive-valued `CustomTools.arguments` was rejected at Flux server-side dry-run because the chart CRD expected map values; that revision did not count as reconciliation. The successful fixture used a schema-compatible alias.
- Used separate tracked revisions to prune Exposition, Plan, four `keepOnDelete` artifact CRs, the ordinary artifact CR, the Service, then retained GatewayGroup and ordinary SecretSource. Checked each applied Git revision, CR deletion/finalization and remote rows. Removing the four retained CRs left the shared artifact; removing the ordinary one deleted it. Final observed counts were **0 Services, 0 Plans, 0 Expositions, 0 matching remote Secrets, 1 intentionally retained group**. Final empty desired-state revision `4fcccc13c8e90389e4a5c9b6b4cda9cba7676177`. Both namespaces were removed.

## Kubernetes APIs and controllers

**All ten kinds and the local webhook path passed.** Fresh `apis-platform`/`apis-proxies`, private PostgreSQL/control plane, proxy and restricted operator registration. Two admission replicas used a newly generated existing PEM serving certificate. Server dry-run of annotated Pods showed `nightly` without the override and `1.3.0` with it; the unpinned Pod was not launched. A real pinned injected Deployment became Ready. Its owned headless and MCP Services exposed 7778/57778 and 7777 respectively; deleting the Deployment garbage-collected both Services.

All ten kinds reconciled independently of the GitOps-guide instance. Core CRs used `status.status` and observed generation; artifact CRs used `status.state`. Five artifact IDs again collapsed to one `artifact.json`. The base endpoint returned a genuine forecast. An in-place Plan change (`2/2`, same remote ID) targeted a **cluster-local** instrumented echo backend: it verified SecretSource credential resolution, request-header rename, and explicit deny without disclosing the token. Never sent that Secret to the public weather backend. Further Plan revisions `3/3`, `4/4`, `5/5` switched `CODE` → `HYBRID` → `TOOLS`; the actually advertised MCP tools matched each surface. Existing PEM and cert-manager were exercised; OpenShift service-CA needs OpenShift and was not claimed.

## Deploy on Kubernetes for production

**Functional single-node topology passed; production infrastructure qualification remains partial.** Installed all four published charts with the guide's values, substituting only lab-specific names, private PostgreSQL and locally trusted DNS/TLS. Fresh `prod-platform`/`prod-proxies`, PVC and keys; 3 control replicas, 2 UI, 1 operator, 2 admission replicas and 3 proxy Pods Ready. Both PDBs had the required healthy counts; a fresh cert-manager issuer/certificate was Ready; both individually addressed admission Pods returned CA-verified AdmissionReviews. UI and control readiness worked through TLS ingress.

- New operator registration and endpoint CRs reached `READY 1/1`. Through the TLS ingress at the organization/Service/version path, verified discovery, `tools/list` and real Paris weather (`12:45`, `11.2 °C`).
- Default deployment: a legacy MCP session initialized on Pod 1 worked through independent loopback forwards to **all three Pods**. A real forecast on Pod 3 used the same session. CPU and memory HPA readings were present (sample 2%, 53%); min/max 3/10. Independent Prometheus instance for this namespace: corrected the ServiceMonitor port and checked all three active targets healthy and three `up == 1` series.
- The old helper treated absence of INFO `ISPN000094` as evidence that replication failed. Release `1.3.0` defaults `org.infinispan.CLUSTER` to WARN. After verifying actual session sharing without overrides, enabled INFO for this category on the fixture and repeated the cross-Pod call after rollout. All three Pods logged the same three-member view. The JGroups headless Service advertised **7778/57778**, but the running proxy was listening on **7800/57800**, not the former pair (`/proc/net/tcp*` and FD_SOCK2 log). The example disables its NetworkPolicy; do not assume port-restricted CNI connectivity from this success.
- Streamed a logical dump of the *actual fixture application database* into a freshly created restore database inside the private PostgreSQL Pod. Verified identical counts of Services/Plans/Expositions/artifacts (`1/1/1/1`) and removed only the restore database. This is not a physical failover or disaster-recovery test.

No separate failure domains, enforcing CNI, managed PostgreSQL HA/failover, external secret manager, public CA/ingress, autoscaling load qualification or enterprise recovery environment was available. No full production badge recommended.

## Badge handoff

First GitOps (direct **and** Flux) and Manage resources with GitOps have complete positive evidence for the documented local journeys. Helm and Kubernetes APIs have release-specific contract and real Minikube topology evidence, not OpenShift certification. The observe guide's literal lowercase-header trace, audit routing, ingestion and rollback passed, but document the mixed-case exception before implying general trace-parent correctness. Hybrid rollback and production infrastructure are not fully verified. Public pages and badges are outside this report's edit scope.

## Teardown

Verified the private node UID before deleting **only** `rr130-dec09-k`. Minikube confirmed its removal; no fixture Docker containers, network or named volumes remained. Removed the scratch directory and checked its absence (including credentials, CLI homes, CA/private keys, kubeconfig, npm packages and disposable Git remotes). No project commits or public documentation edits.
