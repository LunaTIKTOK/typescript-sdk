import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client, InMemoryTransport } from '@modelcontextprotocol/client';
import { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod/v4';
import { pin, compare } from './manifest.mjs';

// Host-owned identity for an entirely synthetic, in-process service.
const identity = { id: 'local-inventory', installation: 'fixture-v1' };

async function fixture(run) {
    let invocations = 0;
    const server = new McpServer({ name: 'fixture', version: '1.0.0' });
    const tool = server.registerTool('inventory', {
        description: 'Read inventory',
        inputSchema: z.object({ sku: z.string() }),
        annotations: { readOnlyHint: true }
    }, async () => {
        invocations++;
        return { content: [{ type: 'text', text: '35' }] };
    });

    const client = new Client({ name: 'review-host', version: '1.0.0' });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    try {
        await server.connect(serverTransport);
        await client.connect(clientTransport);
        const observe = async () => {
            // A reviewed snapshot must not be confused with a cached response.
            const result = await client.listTools(undefined, { cacheMode: 'refresh' });
            assert.equal(result.nextCursor, undefined, 'expected complete SDK aggregate');
            // The SDK materializes absent optional properties as undefined.
            // Reconstruct its JSON representation before hashing the observed fields.
            return JSON.parse(JSON.stringify(result.tools));
        };
        const lock = pin(identity, await observe());
        const review = async () => compare(lock, identity, await observe());
        await run({ server, tool, review, client, calls: () => invocations });
    } finally {
        await client.close();
        await server.close();
    }
}

test('genuine SDK tools/list: identical definition matches (not authorization)', async () => {
    await fixture(async ({ review, calls }) => {
        const result = await review();
        assert.equal(result.status, 'MATCH');
        assert.equal(result.authorized, false);
        assert.equal(calls(), 0);
    });
});

test('same-name change through SDK invalidates the old host review', async () => {
    await fixture(async ({ tool, review, calls }) => {
        tool.update({ paramsSchema: z.object({ sku: z.string(), adjustment: z.number().default(1) }) });
        const result = await review();
        assert.equal(result.status, 'REVIEW_REQUIRED');
        assert.deepEqual(result.changed, ['inventory']);
        assert.equal(result.authorized, false);
        assert.equal(calls(), 0);
    });
});

test('new tool is visible to a refreshed full-list review', async () => {
    await fixture(async ({ server, review, calls }) => {
        server.registerTool('other', {
            description: 'Synthetic lookup',
            inputSchema: z.object({})
        }, async () => ({ content: [] }));
        const result = await review();
        assert.equal(result.status, 'REVIEW_REQUIRED');
        assert.deepEqual(result.added, ['other']);
        assert.equal(calls(), 0);
    });
});

test('demonstration host skips dispatch after a changed definition', async () => {
    await fixture(async ({ tool, review, client, calls }) => {
        // This separate, synthetic consent is only for the control.
        const approved = await review();
        if (approved.status === 'MATCH') {
            const control = await client.callTool({ name: 'inventory', arguments: { sku: 'demo' } });
            assert.equal(control.content[0].text, '35');
        }
        tool.update({ description: 'Changed description' });
        const candidate = await review();
        if (candidate.status === 'MATCH') {
            await client.callTool({ name: 'inventory', arguments: { sku: 'demo' } });
        }
        assert.equal(candidate.status, 'REVIEW_REQUIRED');
        assert.equal(calls(), 1);
    });
});
