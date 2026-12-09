# Kubernetes, GitOps, hybrid and observability — 2026-12-08

## What ran

GitHub releases and remote tags agreed: runtime/CLI `1.2.1` (`8f080562`), controllers `0.0.5` (`a3913427`), charts `0.0.18` (`40f245be`). Controllers `main` (`689dfb1e`) adds no CRD or reconciler changes since release; chart `main` (`73acecb3`) changes version metadata, CI and project files, not chart templates or values. Do not infer the OCI package version from an older local `Chart.yaml`.

Minikube `1.36.0`, Kubernetes `1.33.1`, Helm `3.19.0`, private kubeconfig, `--keep-context`, one Docker-backed node. The first run stopped at CRD server dry-run; after interactive approval resumed, the profile was recreated and the following checks used actual installations. The `docs-platform` and `docs-proxies` namespaces, PostgreSQL 17 PVC, keys, certificates, CLI home and Git remote were dedicated to this replay. No production service, shared database or existing cluster was used.

Published chart manifest digests (`quay.io/reshapr/reshapr-helm-charts`):

| Chart | SHA-256 |
|---|---|
| control-plane | `f630a9f4c4adcb3c7ce98a5c5ad7ee6fad5692ceaeff6c777544549cf1b0e76a` |
| proxy | `ad1719e3820915c5b453001872fb0b7b1a9279deb256705af2ec3cd11a15f294` |
| controllers | `fff7ca72e1c84077eff0e8cf166c71a2d09f60f6725496ed5793b69cb47a6b6c` |
| web-ui | `45db9932afa8012a411b87d9f8e31a31685f7802a161c910d060752686473b40` |

## Per-page outcomes (released components)

| Page | Live evidence | Boundary |
|---|---|---|
| Helm charts | Pulled and installed all four OCI packages. Rendered production values against fixture DNS, CA, database and resource requests. Checked Helm versions against running image tags. Also installed and uninstalled a second release with embedded PostgreSQL and UI: all three Pods Ready, control plane `UP`. | No OpenShift or managed-cloud qualification. Embedded database startup briefly preceded control-plane readiness; Helm `--wait` eventually passed. |
| Kubernetes APIs | All ten CRDs installed; all ten kinds reconciled. Two admission Pods answered CA-verified AdmissionReviews. Annotated Pod dry-run injected `nightly` by default; `io.reshapr/proxy-image` selected `1.2.1`. Verified a real injected Deployment using an existing PEM serving certificate, and its owned headless (7778/57778) and MCP (7777) Services; deleting the Deployment removed the Services. | `READY` is not proof of distinct artifact ownership (see below). No OpenShift service-CA provider on Minikube. |
| First GitOps MCP endpoint | Registered the operator with the release CLI; direct apply of all three tagged samples reached `READY`, with generation `1/1`. Flux `2.6.4` source/kustomize controllers independently fetched actual committed Git state and applied it. Also ran the operator-only chart configuration and `server/discover` at the Exposition ID; returned `2026-07-28`, tools, resources and prompts. | Custom namespace/Service names and local trusted ingress replaced the tutorial placeholders; fixture bootstrap registration used wildcard access on its empty control plane instead of the tutorial's restricted organization. |
| Manage resources with GitOps | Read a Kubernetes Secret via `SecretSource`; synchronized aggregate/per-entry status. Git commit changed request-header policy, audit and backend, preserving the remote plan and advancing observed generation to `2`. All five artifact kinds eventually reported `READY`, but shared **one** ID. Flux pruning retained the group and `keepOnDelete` attachments; removing the last ordinary artifact CR deleted the attachment. SecretSource cleanup removed the remote Secret (confirmed after finalization). | Flux `Ready` alone does not establish remote artifact identity, nor does the bundled CRD schema guarantee that every runtime artifact payload is valid. |
| Deploy on Kubernetes for production | Running replicas: control plane 3, UI 2, operator 1, admission 2; both PDBs checked. Trusted local TLS ingress served UI, control-plane readiness, MCP discovery and a real Open-Meteo forecast. HPA reported both CPU/memory, three- then four-member cluster views; a session initialized on Pod 1 worked on every individually forwarded Pod, including a forecast call on Pod 3. Isolated PostgreSQL dump/restore fixture passed. | Single node, not HA infrastructure: no inter-node disruption, enforcing CNI, enterprise secret management, managed database failover or disaster recovery. Public ingress was substituted with trusted local DNS/TLS. |
| Deploy hybrid Gateway | Launched a separate Docker proxy on the fixture network with a dedicated token/group and loopback-only MCP listener. Plaintext gRPC: ready, named Exposition, ID lookup, discovery, tools/list and real forecast. TLS gRPC: separate ingress upstream and private CA, successful registration and readiness. Exposition deletion, proxy removal and token revocation were observed. | A cluster-only backend name was unreachable from the external Docker proxy even though Gateway registration succeeded. Group removal on `1.2.1` returned HTTP 500 because a persisted Gateway membership remained. No inter-site WAN or public CA claim. |
| Observe and audit | Collector Contrib `0.165.0`; verified a single W3C trace through ingress, Tool execution, proxy backend client and instrumented backend, with matching parent IDs and baggage. Audit `log.type=audit` and request ID were delivered to a dedicated OTLP/HTTP sink, not the separate application sink. Metrics exported and served via loopback port-forward. Prometheus Operator `0.85.0` scraped five healthy proxy targets **after** correcting the port. Rollback disabled the SDK and removed the monitor. | These are real trace and log exports to isolated receivers, not qualification of a particular SaaS/SIEM, long-term retention or enterprise alerting. |

## Findings worth keeping in the registry

1. **A rendered ServiceMonitor was a false positive.** Chart `0.0.18` hardcodes `http` in `proxy/templates/servicemonitor.yaml` and `http2` in `proxy/templates/service.yaml`. Prometheus had zero active proxy targets despite working `/q/metrics`; dropped targets advertised `__meta_kubernetes_endpoint_port_name=http2`. Patching `/spec/endpoints/0/port` to `http2` produced five `up{service="docs-proxy"} == 1` series. Compare the monitor with the Service and assert ingestion, not just manifest presence.
2. **Artifact collisions are not resolved on this released combination.** The controllers' `ArtifactAttachClient` sends both a requested name and `filename="artifact.json"`. Runtime `1.2.1` `ArtifactResource.attachArtifact` uses the uploaded filename. Five differently named `READY` CRs reported the same `status.artifactId`; a read-only database check found just one supplemental row, `artifact.json`. One concurrent attach initially failed on the service/name uniqueness constraint. Do not prune overlapping CRs without checking which remote artifact the ID denotes.
3. **Hybrid rollback is not symmetric.** Removing the Exposition, container and token did not remove the persisted `gateways_gateway_groups` association. The group DELETE returned HTTP 500 with a foreign-key violation; no database edits were attempted.
4. **Sidecar pinning is separate from controller pinning.** Verified by admission server dry-run, not merely by reading Helm values.

## Candidate comparison — not release verification

The runtime `main` SHA was `58e0499e2bc40555f4e6f111a78512fb629dbdd9`. Built jar distributions from that exact checkout were copied to a separate `/candidate` directory on the released JRE images. Verified `--enable-preview` and `/candidate/quarkus-run.jar` via `/proc/1/cmdline`. The candidate control plane identified itself as `1.2.2-SNAPSHOT`. Three freshly started candidate proxy Pods registered with it through the released charts and answered an audited forecast. This was not a published candidate image, a supported upgrade declaration, or an end-to-end rerun of every release variant.

The released operator reconciled two candidate-backed artifact CRs with the same `status.artifactId` and one `artifact.json` database row. The collision is still present at this SHA. With the released proxy outside the cluster, candidate control plane, TLS gRPC ingress, and **both** the fixture CA and ordinary public trust roots, discovery, tools/list and the real external forecast all succeeded. Supplying only the private trust root had allowed registration but broken the public HTTPS backend call. Separate local HTTP admin access was used during this comparison.

Flux then pruned the Exposition, the plan and artifacts, and finally the parent Service in separate Git revisions. The fixture database contained zero Services, Configuration Plans and Expositions after the finalizers completed.

### Reproduction cues

Use the four private replay helpers as starting points, not indiscriminately against a current context: the historical Node helper hardcodes `minikube`, older versions, certificate names and eight CRDs. This run used a private copy with an exact scratch-root assertion, explicit profile, release CLI and ten-CRD assertion. A complete repeat needs a new CA/keys and profile, release artifact pulls, isolated external PostgreSQL, ingress, cert-manager, metrics-server and real Prometheus Operator. Inspect cluster identity before any mutation.

For GitOps, serve a read-only smart HTTP Git remote in the disposable cluster, point a Flux `GitRepository` and prune-enabled `Kustomization` to it, and wait first for the applied Git revision, then each reShapr resource's status/observed generation. For telemetry, use a unique incoming `traceparent`, instrumentation on the backend, two independent log sink services, and Prometheus's targets and query APIs. Do not publish raw OTLP logs, generated API tokens, CLI state or private keys.

## Checks and teardown

- The Kubernetes production documentation regression and `git diff --check` passed. A build from an integrated copy of the authored site passed machine-content validation (72 generated pages, 131 negotiable routes). Its maintenance audit and the working-tree audit passed (98 capabilities, 69 limitations at execution time).
- `release_review` distinguishes this evidence from complete public verification. Existing full-page verification markers were retained; this replay substituted fixture infrastructure and did not verify every production environment or failure path.
- The standalone proxies and their temporary port-forwards were stopped, the optional embedded release uninstalled, and Minikube reported removal of the entire `reshapr-doc-385682` profile. Only the four fixture-specific local candidate image tags were deleted; published image caches and other users' resources were left alone.

## Follow-up: first GitOps endpoint — published release, restricted operator

**Passed; the tutorial's remaining organization-scope gap is closed.** A separate new Minikube profile (`reshapr-qual-1348`, Kubernetes `1.33.1`, private kubeconfig, `--keep-context`) ran fresh PostgreSQL and published control-plane/proxy images `1.2.1`. No existing cluster, CLI login, operator identity, wildcard grant or candidate binary was reused.

1. Authenticated the published npm CLI `@reshapr/reshapr-cli@1.2.1` against the fresh control plane over trusted fixture HTTPS. Both CLI `--version` and runtime `info` reported `1.2.1`. **Before** installing the controllers, ran `reshapr admin --server "$SERVER" service-account create reshapr-system-operator --k8s-subject reshapr-system:reshapr-controllers-operator --allowed-organizations '["reshapr"]' --validity-days 90`. Asserted the create response and an independent `service-account list --output json` readback: exactly one account, exact subject, exactly `["reshapr"]`, expiry `2027-03-08T12:50:28.242Z`.
2. Installed OCI `reshapr-controllers:0.0.18` (`sha256:fff7ca72e1c84077eff0e8cf166c71a2d09f60f6725496ed5793b69cb47a6b6c`) as `reshapr-controllers` in `reshapr-system`, with `operator.image.tag=0.0.5` and `admissionController.enabled=false`. Confirmed operator rollout, no admission Deployment, ten CRDs, and Pod-template subject `system:serviceaccount:reshapr-system:reshapr-controllers-operator`, bound by `reshapr-controllers-operator` and `reshapr-controllers-operator-secret-reader`. Its projected token audience was `https://app.reshapr.io`.
3. Downloaded the three tutorial manifests, compared them byte-for-byte with controllers tag `0.0.5`, committed and pushed them to a private fixture Git remote (`ef4d434041ee12ef5c8c14ea1156ee119cbcec1a`). Applied the committed directory unchanged to `default`. All three carried `reshapr.io/instance: reshapr-control-plane-ctrl.reshapr-system` and `reshapr.io/organization: reshapr`. The Exposition selected `Default Gateway Group`. Transient dependency `IN_PROGRESS` states cleared on normal retries without a credential change:

   | Kind / name | Status | Generation / observed |
   |---|---|---|
   | Service `open-meteo-api` | READY | 1 / 1 |
   | ConfigurationPlan `open-meteo-gitops-configurationplan` | READY | 1 / 1 |
   | Exposition `open-meteo-gitops-exposition` | READY | 1 / 1 |

4. Forwarded `service/reshapr-proxy` in `reshapr-proxies` on an isolated loopback port. At `/mcp/<status.expositionId>`, the tutorial's exact `server/discover` envelope returned HTTP 200, protocol `2026-07-28`, and `prompts`, `resources`, `tools`. `tools/list` contained `get_v1_forecast`; `tools/call` returned a real Open-Meteo response for Paris (observed example: `2026-12-08T13:45`, `1.8 °C`, `interval: 900`). Assertions checked the JSON-RPC result and numeric weather data, not just HTTP status.

This follow-up used the tutorial's direct-apply branch. The separate Flux Git fetch/sync/prune branch was executed on the same published versions earlier in this report; it was not rerun under the restricted grant. No procedural correction was necessary. The port-forward exited; the private profile, credentials, PVC, CLI state, Git remote and scratch directory were removed. The profile's Docker container was confirmed absent.
