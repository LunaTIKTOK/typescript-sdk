# Host-side tool review: SDK integration pilot

An experimental fork-local integration of Petit Lapin's [MCP Manifest Lock](https://github.com/LunaTIKTOK/petit-lapin-mcp/tree/manifest-lock-pilot/experiments/manifest-lock) with the official TypeScript SDK v2.6.0.

A reviewed tool catalog can change while an agent is running. This example uses the SDK's own in-memory transport, genuine tool registration and updated definitions, and a refreshed full-list request. It demonstrates a host-side condition for invalidating its previous review, not an SDK vulnerability claim or a proposed protocol change.

## Reproduce

From this directory, with Node.js 24:

```sh
npm ci --ignore-scripts
npm test
```

The four tests verify:

- An unchanged catalog matches but does not grant permission.
- Updating the arguments of an existing tool invalidates the review.
- Adding a tool invalidates the review.
- A demonstration host invokes one separately approved synthetic control, then skips the changed candidate. The invocation count remains one.

The SDK's `listTools(undefined, { cacheMode: 'refresh' })` retrieves a fresh aggregate instead of reusing cached metadata. The SDK can represent omitted optional properties as undefined; convert its typed output to JSON before pinning. This observes the SDK's projected tool descriptors, not unknown fields that the SDK may have dropped from raw wire messages. See the [SDK client documentation](https://ts.sdk.modelcontextprotocol.io/v2/clients/calling) and [cache options](https://ts.sdk.modelcontextprotocol.io/v2/api/%40modelcontextprotocol/client/client/client.html).

## Boundaries

The demonstration is not a general authorization system: matching metadata proves neither behavior nor authority. The fixture's identity is a host-owned synthetic string, not a cryptographically authenticated third party. A server can change after listing; remote dispatch needs separate authorization, connection identity, and version binding. The example neither makes network tool calls nor modifies external state. No model keys, infrastructure or user records are involved.

This directory is deliberately isolated from upstream workspace packages and CI. No upstream issue or PR is claimed. The copied Manifest Lock module and standalone pilot are MIT-licensed (LICENSE-MIT); upstream files retain their existing licenses.
