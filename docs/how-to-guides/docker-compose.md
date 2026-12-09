---
verification:
  product: reShapr
  version: 1.3.0
  date: 2026-12-09
---

# Docker Compose

Learn how to run reShapr locally using Docker Compose for development and testing purposes.

:::tip Watch the setup
The [11-second local Docker demo](https://youtu.be/ECZAiXbSwDc) previews the startup flow. Use this guide for version-pinned commands and verification.
:::

## Prerequisites

Before you begin, make sure you have the following installed on your machine:

- **[Docker](https://docs.docker.com/get-docker/)** with Docker Compose v2, or **[Podman](https://podman.io/)** with Compose support
- **[Node.js](https://nodejs.org/)** 20 or later, required by the reShapr CLI
- The **reShapr CLI** installed globally:

```bash
npm install -g @reshapr/reshapr-cli@1.3.0 --allow-scripts=@scarf/scarf
```

## Quick start with the CLI

The simplest way to run reShapr locally is through `reshapr run`. Pin the release so the downloaded Compose file, container images, and this guide use the same version:

```bash
reshapr run --release 1.3.0
```

The CLI downloads the release-owned [`docker-compose-all-in-one.yml`](https://github.com/reshaprio/reshapr/blob/1.3.0/install/docker-compose-all-in-one.yml), updates its reShapr image tags to `1.3.0`, caches it under `~/.reshapr/`, and starts the stack in the background.

Without `--release`, the CLI resolves the latest GitHub release. Keep the explicit version when reproducing this guide.

The CLI auto-detects Docker or Podman. To select one explicitly, use `--engine`:

```bash
reshapr run --release 1.3.0 --engine podman
```

On a clean rootless Podman installation, the release file's `library/postgres:17-alpine` may fail short-name resolution even if the CLI reports that the stack started. If the PostgreSQL container is missing, override its `image` with `docker.io/library/postgres:17-alpine` using the [local Compose override](#add-a-local-compose-override). Check the containers and run `reshapr info` after login rather than relying on the startup message.

On a Mac you can also run the stack without Docker or Podman. See [Run on apple/container](./run-on-apple-container.md).

Add the optional Web UI with `--ui`:

```bash
reshapr run --release 1.3.0 --ui
```

The Web UI addon is downloaded from the same release and becomes available at `http://localhost:3333`. The compose files are cached at `~/.reshapr/docker-compose-<release>.yml` and `~/.reshapr/docker-compose-ui-addon-<release>.yml`.

### Add a local Compose override

The [1.3.0 CLI](https://github.com/reshaprio/reshapr/blob/1.3.0/cli/src/commands/run.ts) accepts repeatable `-f` / `--compose-file` options. The selected runtime release is independent of the CLI version.

For example, with that CLI and an existing `./local.override.yaml`:

```bash
reshapr run --release 1.3.0 --engine docker --ui --compose-file ./local.override.yaml
```

The CLI merges the release base, optional UI addon, then each local file in command-line order. Keep the files in place: `status` and `stop` reuse the saved paths. If you run Compose manually instead, supply `-f ./local.override.yaml` after your original files.

## Check status

Once the containers are running, verify their status:

```bash
reshapr status
```

The output identifies the selected release and container engine, then reports the Compose service status. Names and timestamps depend on your local engine and are not stable identifiers.

The control plane is available at **`http://localhost:5555`** and the MCP proxy at **`http://localhost:7777`**.

## Log in with the CLI

With your user created, authenticate the CLI against your local control plane:

```bash
reshapr login --server http://localhost:5555
```

You'll be prompted for your username and password. Once authenticated:

:::info
The default username is `admin`, and the default password is `password`.
:::

```bash
reshapr login --server http://localhost:5555
```

```bash
ℹ️  Enter your credentials
✅ Login successful!
ℹ️  Welcome, admin!
ℹ️  Organization: reshapr
✅ Configuration saved to /Users/you/.reshapr/config
```

> From here, follow **[Your First MCP Endpoint, End to End](../tutorials/getting-started.md)** to import a versioned API contract, expose it, and call a Tool through the local proxy.

## Stop the containers

When you're done, shut everything down:

```bash
reshapr stop
```

This runs the selected engine's Compose `down` command on every saved compose file, including the Web UI addon when enabled, and cleans up the run state.

## Manual setup (without the CLI)

If you prefer to manage Docker Compose directly, check out the same release used by this guide:

```bash
git clone --branch 1.3.0 --depth 1 https://github.com/reshaprio/reshapr.git
cd reshapr
```

The checked-in Compose files reference `nightly` images. Before starting them, replace the `nightly` tags for the control plane and Gateway in `install/docker-compose-all-in-one.yml`, and for the Web UI in `install/docker-compose-ui-addon.yml` if used, with `1.3.0`. Leave the PostgreSQL image unchanged.

Start all services (control plane, proxy, and database) at once:

```bash
docker compose -f install/docker-compose-all-in-one.yml up -d
```

To include the Web UI, compose the addon with the base file:

```bash
docker compose -f install/docker-compose-all-in-one.yml \
  -f install/docker-compose-ui-addon.yml up -d
```

With Podman, replace `docker compose` with `podman compose` in these commands.

```bash
podman compose -f install/docker-compose-all-in-one.yml up -d
```

```bash
docker compose -f install/docker-compose-all-in-one.yml down
```

## Result

`reshapr status` reports the Compose services as running, the control plane responds at `http://localhost:5555`, and the proxy accepts MCP requests at `http://localhost:7777`.

## Limits

- This topology is intended for local development and testing, not production availability or durability.
- To experiment with replicated Gateway sessions, use the separate [release-owned cluster Compose example](https://github.com/reshaprio/reshapr/blob/1.3.0/install/docker-compose-cluster.yml), not the all-in-one stack. Its `keystore-init` service generates the shared JCEKS file required by the two Gateways. As with the manual setup above, pin the reShapr image tags before starting it.
- Local credentials and ports in this guide use the release defaults; change them before exposing the stack beyond your machine.
- The default PostgreSQL data directory is a **host bind mount** (`~/tmp/reshapr-data`), not a project-scoped named volume. `down` leaves that directory in place. Separate test runs need separate data directories, not just different Compose project names. Keep the same `HOME`, project name and file list for lifecycle commands.

## Next step

- **[Your First MCP Endpoint, End to End](../tutorials/getting-started.md)** — import, expose, and call an API Tool
- **[Helm Charts Overview](../references/helm-charts.md)** — choose a Kubernetes deployment topology
- **[How it works](../overview/how-it-works.md)** — understand the reShapr architecture
