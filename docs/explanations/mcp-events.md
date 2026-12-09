---
verification:
  product: reShapr
  version: 1.3.0
  date: 2026-12-09
description: Understand how AsyncAPI operations become MCP events and publishing Tools, and when to use polling, streaming, Resource updates or webhooks.
---

# MCP Events: from an AsyncAPI channel to an agent

“An order was created” is a fact an agent can react to. “Create an order” is a command the agent can send. The [official MCP Events overview](https://modelcontextprotocol.io/extensions/events/overview) and the [extension specification](https://github.com/modelcontextprotocol/ext-events) define how a client discovers and receives **facts**. Sending a command is an ordinary MCP Tool call, not an Events method.

## One AsyncAPI contract, two directions

MCP Events does not require AsyncAPI or Kafka. reShapr uses an **AsyncAPI 3.x document** so the application owner can reuse the channel names, operations and message schemas they already maintain. Importing it creates an `ASYNC` Service. The Configuration Plan selects which operations to expose. Read `action` from **the application's point of view**: when the shop sends, the Gateway consumes; when the shop receives, the Gateway publishes.

The [orders contract](https://github.com/reshaprio/reshapr/blob/1.3.0/dev/mcp-events/orders-asyncapi.yaml) illustrates which names appear on the wire:

| AsyncAPI concept | What an MCP client sees |
|---|---|
| `operations.onOrderCreated`, `action: send`, referring to `channels.orderCreated` | An event type named **`orderCreated`**, after the channel key, not the operation or message name. The same channel is also available as the Resource `events://orderCreated`. |
| Channel `address: orders.created` | The physical Kafka topic the Gateway reads, **not** the name passed to `events/poll`. A channel's `bindings.kafka.topic` overrides its address; without either, reShapr uses the channel key. |
| The channel message's `payload` | The event type's `payloadSchema` describes the delivered `data`. reShapr derives a separate `inputSchema` for subscription arguments: top-level string, number, integer and boolean fields become optional equality filters. For example, `org` can restrict which orders arrive. |
| `operations.createOrder`, `action: receive`, referring to `channels.createOrderCommand` | A Tool named **`createOrder`**, after the operation key. Its arguments follow the command payload schema: `customerId` and `amount` are required in this example. Calling it publishes to `orders.commands.create`. The receipt confirms broker publication, not that the shop created an order. |

## Native Events: receive the occurrence

On reShapr's `2026-07-28` dialect, check `server/discover` for `io.modelcontextprotocol/events`, then call `events/list`. Choose one of the `delivery` modes **advertised for that event type**. Each occurrence carries the event name, an `eventId`, a timestamp and the actual `data`. Polling returns a cursor for the entire page; streaming supplies one per event. For webhooks, persist the supplied safe delivery checkpoint rather than deriving a position from the event ID.

| Delivery mode | Method | When to use it |
|---|---|---|
| `poll` | `events/poll` | A worker wakes periodically. Process the batch, then save the returned **page cursor**, even for an empty batch. Follow `hasMore` and `nextPollMs`. |
| `push` | `events/stream` | A connected client wants occurrences as they happen over SSE. Heartbeats distinguish a quiet topic from a silent connection. Save the last processed cursor before reconnecting. |
| `webhook` | `events/subscribe`, `events/unsubscribe` | A service can receive signed callback POSTs without holding a connection open. Register or renew before `refreshBefore`; unsubscribe when finished. |

A fresh poll or stream without a cursor starts **from now**, not at the beginning of the topic. A cursor is a bookmark, not an event ID or an exactly-once guarantee. Kafka retention bounds how far back reShapr can resume; `truncated` warns of a possible gap.

## Resource fallback: receive a URI, then read the data

A client that understands MCP Resources but **does not implement the Events extension** can consume the same channel without calling any `events/*` method:

1. Discover `events://orderCreated` with `resources/list` and open `subscriptions/listen` for that URI.
2. Wait for `notifications/resources/updated`. It means **“this URI changed”**; it does not contain the order. Several orders can produce one notification.
3. While the listener is still connected, call `resources/read` with the URI and subscription ID on the **same Gateway replica**. The read drains that listener's buffered messages. `lostEvents` signals buffer loss; there is no cursor for replay after disconnect.

**Client compatibility is not protocol-version compatibility.** This fallback works without the extension, but reShapr implements `subscriptions/listen` only in `2026-07-28`. On the older session-based dialects, `resources/list` and `resources/read` exist, but the Gateway does not implement legacy `resources/subscribe` or `resources/unsubscribe`. Those clients cannot establish the live notification flow above. See the [method-by-version matrix](../references/mcp-support.md).

## Current implementation limits

- **One standalone AsyncAPI 3.x document (YAML or JSON).** Bundle external files before importing. Internal `$ref` pointers such as `#/channels/orderCreated` and `#/components/messages/OrderCreated` work; references to another file or URL are not resolved.
- **One message schema per channel.** reShapr uses the first entry in `channel.messages`; it does not derive an event type for each message variant. Use JSON payloads; Avro and Schema Registry are not supported.
- **Kafka is the only implemented broker binding.** The channel-to-MCP mapping is separate from the [broker adapter interface](https://github.com/reshaprio/reshapr/blob/1.3.0/proxy/src/main/java/io/reshapr/proxy/events/EventBrokerFactory.java), so another broker can be added without changing the client-facing model. Declaring a different protocol in AsyncAPI does not enable it today.

## What reShapr adds

### One filter for the whole Exposition

The MCP extension lets a **client** pass subscription arguments. Separately, reShapr lets the **operator** put a global filter on the Configuration Plan's backend endpoint. For example, `kafka://broker:9092?filter=json:$.org==foobar` restricts every consumed channel on that Exposition to records whose `org` is `foobar`, including the Resource fallback. An Events client can further request `customerId = c42`: it receives only orders matching **both** conditions. Omitting the client argument does not remove the operator's filter.

This selects **records**, not fields: a matching order still contains its full payload. The rule does not constrain what `createOrder` can publish and does not grant per-user access. Use separate Plans and Expositions for different endpoint-wide policies.

### A short message history for Resource readers

If three orders arrive between a Resource notification and the client's read, the client needs more than the latest order. On each Gateway replica, the event hub keeps a bounded, in-memory [`ChannelBuffer`](https://github.com/reshaprio/reshapr/blob/1.3.0/proxy/src/main/java/io/reshapr/proxy/events/ChannelBuffer.java) for each exposed `send` channel of an Exposition. Messages that pass the endpoint filter get a local sequence number. Each live Resource subscriber has its own read position: `resources/read` returns the retained messages since **that subscriber's** last read and advances only its position. Reading the three orders does not consume them for another subscriber.

This short history does **not** require the broker to support replay: it covers messages the replica has already received while the subscriber was listening. A new subscriber starts at the latest sequence. If unread messages expire or are evicted for space, the next read reports how many were missed in `lostEvents`. Disconnecting discards the subscriber's position; restarting the replica discards the buffer.

That local position is **not** the resumable cursor returned by `events/poll` or `events/stream`. With Kafka, those cursors refer to positions in the broker's retained log. A future adapter for a push-only protocol could use the same buffer for live Resource readers, but the buffer alone would not give it durable replay or recover messages the Gateway never received.

### Configure the delivery window

`RESHAPR_GATEWAY_EVENTS_BUFFER_SIZE` limits the number of messages per channel (default `1000`); `RESHAPR_GATEWAY_EVENTS_BUFFER_TTL` limits their age (default `300000` ms, or five minutes). Either limit can cause a slow reader to miss messages. Increasing these limits lets the Gateway keep more local history without changing the broker's replay window. See [Event delivery settings](../references/environment-variables.md#event-delivery) for consumer shutdown grace, replica identity, and webhook leases, timeouts and retries.

When deploying multiple replicas or enabling callbacks, also consider:

- **Replicas:** Resource buffers and webhook leases belong to the serving Gateway replica. With the Kafka adapter, each listening replica uses its own consumer group, and polling resumes from a cursor in the broker's log.
- **Webhooks:** reShapr requires an authenticated principal and normally a publicly routable HTTPS callback. A new, unverified receiver must answer a signed challenge. Verify each delivery and deduplicate by `webhook-id`. Retries are bounded; if delivery is abandoned, the safe cursor does not advance past that record. Renewing a live lease extends it; when delivery needs to resume, broker retention bounds recovery from the checkpoint.

To try both client paths against the same topic, follow [Expose Kafka Events](../how-to-guides/expose-kafka-events.md).
