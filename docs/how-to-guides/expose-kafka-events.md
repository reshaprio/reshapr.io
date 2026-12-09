---
verification:
  product: reShapr
  version: 1.3.0
  date: 2026-12-09
description: Expose a Kafka orders topic through MCP, read filtered events, publish a command, and receive a signed webhook.
---

# Expose Kafka events to an MCP client

Use one AsyncAPI document to read order events and to publish a `createOrder` command. This lab targets the [1.3.0 runtime](https://github.com/reshaprio/reshapr/tree/1.3.0). For the delivery tradeoffs, see [MCP Events](../explanations/mcp-events.md).

## Prerequisites

- A fresh, disposable reShapr `1.3.0` control plane, a gateway registered with its default Gateway Group, and the matching CLI. Use an account that can import a Service and create a Plan and Exposition. On a reused instance, `import --be` can reuse an existing default Plan instead of changing its endpoint or generating a key.
- A local checkout of the [reShapr `1.3.0` tag](https://github.com/reshaprio/reshapr/tree/1.3.0). Run the commands from the repository root so the orders contract and the scripts under `dev/mcp-events/` are available. See the [build instructions](https://github.com/reshaprio/reshapr/blob/1.3.0/BUILD.md) if building from source.
- Bash, Docker, `curl` and `jq`. No existing Kafka cluster or local `rpk` installation is needed: the next step starts Redpanda and runs `rpk` inside its container.
- **Optional webhook test only:** OpenSSL in the lab shell and Python 3 where the receiver will run (on the gateway host or inside the disposable gateway container).

## Set up the lab

Start **one** disposable broker. For a containerized gateway, use its private lab network. The internal hostname and advertised port must be reachable **from the gateway**, not just the CLI:

```bash
export REDPANDA_CONTAINER="orders-mcp-lab-$$"
read -rp 'Private gateway lab Docker network: ' LAB_NETWORK
docker run -d --rm --name "$REDPANDA_CONTAINER" --network "$LAB_NETWORK" --network-alias redpanda \
  docker.redpanda.com/redpandadata/redpanda:v24.3.7 \
  redpanda start --mode=dev-container --smp=1 --memory=512M \
  --kafka-addr=0.0.0.0:9092 --advertise-kafka-addr=redpanda:9092
BACKEND='kafka://redpanda:9092?filter=json:$.org==foobar'
```

For a **host-running gateway instead**, publish a free loopback port. The internal listener lets the [tracked fake order service](https://github.com/reshaprio/reshapr/blob/1.3.0/dev/mcp-events/fake-order-service.sh) use `rpk` inside the container.

```bash
export REDPANDA_CONTAINER="orders-mcp-lab-$$"
docker run -d --rm --name "$REDPANDA_CONTAINER" -p 127.0.0.1:19092:19092 \
  docker.redpanda.com/redpandadata/redpanda:v24.3.7 \
  redpanda start --mode=dev-container --smp=1 --memory=512M \
  --kafka-addr=internal://0.0.0.0:9092,external://0.0.0.0:19092 \
  --advertise-kafka-addr=internal://localhost:9092,external://localhost:19092
BACKEND='kafka://localhost:19092?filter=json:$.org==foobar'
```

In either topology, create both topics and note the broker name for the second terminal:

```bash
rpk() { docker exec -i "$REDPANDA_CONTAINER" rpk "$@"; }
rpk cluster health      # wait until Healthy is true
rpk topic create orders.created orders.commands.create -p 1 -r 1
echo "$REDPANDA_CONTAINER"
```

Log in to the lab and import the [tracked orders document](https://github.com/reshaprio/reshapr/blob/1.3.0/dev/mcp-events/orders-asyncapi.yaml):

```bash
read -rp 'Lab control plane URL: ' CTRL
reshapr login --server "$CTRL"
reshapr import -f dev/mcp-events/orders-asyncapi.yaml --be "$BACKEND" --apiKey
```

Use the printed `/mcp/…` path with the gateway's actual origin, adding `http://` or `https://` if the CLI printed only `host:port/path`. Copy the **Exposition key**, not an admin key. This lab uses `x-reshapr-key`, not `Authorization: Bearer`. Define this helper in each terminal that sends MCP calls:

```bash
read -rp 'Full lab MCP URL: ' MCP
read -rsp 'Exposition key: ' KEY; echo
rpc() {
  local method=$1 params=$2 id=$3 pv=2026-07-28 target
  local -a headers=(-H 'Content-Type: application/json' -H "x-reshapr-key: $KEY"
    -H "Mcp-Method: $method" -H "MCP-Protocol-Version: $pv")
  target=$(jq -r '.name // .uri // empty' <<<"$params")
  if [[ -n $target ]]; then headers+=(-H "Mcp-Name: $target"); fi
  jq -cn --arg m "$method" --arg v "$pv" --argjson p "$params" --argjson i "$id" \
    '{jsonrpc:"2.0",id:$i,method:$m,params:($p * {_meta:{"io.modelcontextprotocol/protocolVersion":$v}})}' |
    curl --fail-with-body -sSN "${headers[@]}" --data-binary @- "$MCP"
}
rpc events/list '{}' 1 | jq '.result.events[] | {name,delivery,inputSchema,payloadSchema}'
```

Expect `orderCreated` (channel key, **not** operation `onOrderCreated`), with modes `poll`, `push` and, when enabled, `webhook`. `inputSchema` describes optional subscription arguments; `payloadSchema` describes what arrives. If a call returns HTTP 200 without a result, inspect `.error`; HTTP 401 usually means the API key is missing or incorrect.

## Poll from a known position

Get a cursor **before** producing two records. A poll without a cursor starts at the end of the topic.

```bash
event='{"name":"orderCreated","arguments":{"org":"foobar"}}'
cursor=$(rpc events/poll "$event" 2 | jq -er '.result.cursor')
printf '%s\n' '{"orderId":"ignored","org":"acme"}' '{"orderId":"first","org":"foobar"}' |
  rpk topic produce orders.created
page=$(rpc events/poll "$(jq -c --arg c "$cursor" '. + {cursor:$c}' <<<"$event")" 3)
jq '.result | {events,cursor,hasMore,nextPollMs,truncated}' <<<"$page"
```

Only `first` should appear. Save the **page** cursor after processing, including empty pages. Poll again immediately if `hasMore` is true; otherwise wait `nextPollMs`. `truncated` means there may be a gap.

## Stream events and publish a command

Open an SSE stream from that page's cursor:

```bash
cursor=$(jq -er '.result.cursor' <<<"$page")
rpc events/stream "$(jq -c --arg c "$cursor" '. + {cursor:$c,heartbeatMs:5000}' <<<"$event")" 4
```

Wait for `notifications/events/active`. Keep the connection open. In a second terminal, set `REDPANDA_CONTAINER` to the actual container name printed by `echo "$REDPANDA_CONTAINER"` in the setup shell, then start the fake service **before** calling the Tool (it consumes from the end of the commands topic):

```bash
read -rp 'Lab broker container name: ' REDPANDA_CONTAINER
export REDPANDA_CONTAINER
bash dev/mcp-events/fake-order-service.sh
```

In another shell with the `rpc` helper:

```bash
rpc tools/call '{"name":"createOrder","arguments":{"customerId":"c1","amount":42,"org":"foobar"}}' 5 |
  jq '.result // .error'
```

The `published` receipt names `orders.commands.create`. It does **not** confirm order creation. Watch the fake service read the command; then look for the separate `CMD-…` order in a `notifications/events/event` frame. Heartbeats are not orders. Stop the stream with Ctrl-C; supply the last processed cursor to resume.

## Read from a Resource subscription

Open a listener in a terminal with `rpc`. Its request ID identifies this subscription:

```bash
rpc subscriptions/listen '{"notifications":{"resourceSubscriptions":["events://orderCreated"]}}' 6
```

Wait for `notifications/subscriptions/acknowledged`, then repeat the `createOrder` call in another terminal. When `notifications/resources/updated` arrives, read the URI **on the same gateway replica**, while the listener is still connected:

```bash
rpc resources/read '{"uri":"events://orderCreated","_meta":{"io.modelcontextprotocol/subscriptionId":6}}' 7 |
  jq -r '.result.contents[0].text | fromjson'
```

Look in `events[].payload` for the order; check `lostEvents` for buffer loss. A second immediate read with no intervening record returns an empty `events` array. Stop the listener with Ctrl-C.

## Optional: receive a signed webhook

This loopback test needs Python 3 and OpenSSL. Run the receiver **on the gateway host**, or in the gateway's network namespace for a containerized lab. For this test only the gateway must allow loopback HTTP callbacks (`reshapr.gateway.events.webhook.allow-insecure=true`; enabled in the dev profile at this revision). Never enable this exception on a shared or production gateway. Use a public HTTPS callback there.

In the lab shell with `rpc`, generate a **signing secret**, distinct from the Exposition key. Use an unused port and a fresh private directory for the checkpoint.

```bash
HOOK_STATE="./orders-webhook-$$"
(umask 077 && mkdir "$HOOK_STATE") || exit 1
export WEBHOOK_SECRET="whsec_$(openssl rand -base64 32)"
```

For a host gateway, launch the [tracked receiver](https://github.com/reshaprio/reshapr/blob/1.3.0/dev/mcp-events/webhook-receiver.py) with Python: the file is not tracked as executable.

```bash
python3 dev/mcp-events/webhook-receiver.py 18099 "$HOOK_STATE/cursor" &
RECEIVER=$!
```

For a **containerized disposable gateway instead**, run it in the gateway container, which must have Python 3 and a writable home directory. This uses the same receiver on stdin; the callback binds only the gateway's loopback interface.

```bash
read -rp 'Disposable gateway container name: ' LAB_GATEWAY
docker exec -i -e WEBHOOK_SECRET "$LAB_GATEWAY" sh -c \
  'umask 077; mkdir "$HOME/orders-hook-lab" || exit 1
   exec python3 - 18099 "$HOME/orders-hook-lab/cursor"' \
  < dev/mcp-events/webhook-receiver.py &
RECEIVER=$!
```

Wait for `webhook receiver listening`, then subscribe:

```bash
event='{"name":"orderCreated","arguments":{"org":"foobar"}}'
sub=$(jq -cn --argjson e "$event" --arg secret "$WEBHOOK_SECRET" \
  '$e + {delivery:{mode:"webhook",url:"http://127.0.0.1:18099/hook",secret:$secret}}')
rpc events/subscribe "$(jq -c '. + {ttlMs:60000}' <<<"$sub")" 8 |
  jq '.result // .error'
```

Look for `endpoint verified` in the receiver and `id`, `cursor` and `refreshBefore` in the grant. Repeat the `createOrder` call. Wait for the receiver to display the order and persist a checkpoint. For the containerized receiver, first copy its checkpoint:

```bash
# Container receiver only
docker exec "$LAB_GATEWAY" sh -c 'cat "$HOME/orders-hook-lab/cursor"' > "$HOOK_STATE/cursor"
```

**Before `refreshBefore`**, renew with that checkpoint. Check `deliveryStatus`, then unsubscribe:

```bash
rpc events/subscribe "$(jq -c --arg c "$(cat "$HOOK_STATE/cursor")" \
  '. + {cursor:$c,ttlMs:60000}' <<<"$sub")" 9 | jq '.result // .error'
rpc events/unsubscribe "$sub" 10 | jq '.result // .error'
```

Stop the host receiver with `kill "$RECEIVER"` or stop the disposable gateway container after unsubscribing. Then clear the local state:

```bash
wait "$RECEIVER" || true
rm -f "$HOOK_STATE/cursor"; rmdir "$HOOK_STATE"
unset WEBHOOK_SECRET sub KEY
```

The demo verifies signatures and rejects stale timestamps, but remembers previously seen `webhook-id` values **only in memory**. Use durable deduplication and checkpoints for a real receiver.

## Clean up

Stop the fake service with Ctrl-C. Stop the **lab** broker with `docker stop "$REDPANDA_CONTAINER"`; the `--rm` container has no persistent lab data. Remove only the Exposition, Plan and Service created for this exercise, in that order, or discard the disposable control plane. Stop the lab gateway or restore its secure webhook settings.
