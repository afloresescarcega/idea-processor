import { describe, expect, it } from 'vitest';
import { createDefaultHarness, generateLocalToolCalls } from './index';
import type { DocumentSnapshot, HarnessPlugin, InlineAnchorAugmentation } from './types';
import { SAMPLE_SYSTEM_CONTEXT } from '../data/sampleDocument';

const STARTER_SNAPSHOT: DocumentSnapshot = {
  docId: 'idea-doc-test',
  title: 'Project-Level Permissions & External Guest Invites',
  activeBlockId: 'b_5',
  wordCount: 168,
  updatedAt: Date.now(),
  blocks: [
    {
      id: 'b_1',
      index: 0,
      type: 'heading',
      level: 1,
      text: 'Project-Level Permissions & External Guest Invites',
      wordCount: 6,
    },
    {
      id: 'b_2',
      index: 1,
      type: 'paragraph',
      text: 'Enterprise prospects stall because inviting an external contractor lets them see every internal project in the sidebar.',
      wordCount: 18,
    },
    {
      id: 'b_3',
      index: 2,
      type: 'paragraph',
      text: 'Let a project lead invite an external guest as viewer or commenter, and give admins a visibility toggle for Invite Only.',
      wordCount: 22,
    },
    {
      id: 'b_5',
      index: 3,
      type: 'paragraph',
      text: 'Maybe we just add a guest_project_ids array on workspace_members and filter the sidebar project list on the frontend. InviteMemberModal only needs a project picker.',
      wordCount: 25,
      voiceBlobs: [
        {
          id: 'vb_1',
          transcript: 'What happens if a teammate drops a deep link to an Invite Only project in Slack?',
          durationSec: 12,
          createdAt: Date.now(),
          status: 'raw',
        },
      ],
    },
    {
      id: 'b_6',
      index: 4,
      type: 'paragraph',
      text: 'On Monday we flip existing workspaces so new projects default to Invite Only, and auto-downgrade guests after 30 days.',
      wordCount: 20,
    },
    {
      id: 'b_8',
      index: 5,
      type: 'paragraph',
      text: 'ProjectHeader should stay calm and security teams need a clear audit trail for external guest invites.',
      wordCount: 16,
    },
  ],
};

describe('Idea Processor EditorHarness (MCP-like tool-call API)', () => {
  it('registers all 6 built-in tools and handles MCP JSON-RPC 2.0 calls & resources', () => {
    const harness = createDefaultHarness();
    harness.setSnapshot(STARTER_SNAPSHOT);
    harness.setSystemContext(SAMPLE_SYSTEM_CONTEXT);

    const listRes = harness.handleJsonRpc({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/list',
    });

    const tools = (listRes.result as { tools: Array<{ name: string }> }).tools;
    expect(tools.map((t) => t.name)).toEqual([
      'emit_system_delta',
      'emit_migration_plan',
      'emit_pushback',
      'emit_architecture_contract',
      'emit_work_breakdown',
      'emit_inline_anchor',
    ]);

    const resList = harness.handleJsonRpc({
      jsonrpc: '2.0',
      id: 2,
      method: 'resources/list',
    });
    const uris = (resList.result as { resources: Array<{ uri: string }> }).resources.map(
      (r) => r.uri
    );
    expect(uris).toEqual(['document://current', 'context://system']);

    const ctxRead = harness.handleJsonRpc({
      jsonrpc: '2.0',
      id: 3,
      method: 'resources/read',
      params: { uri: 'context://system' },
    });
    const ctxText = (ctxRead.result as { contents: Array<{ text: string }> }).contents[0].text;
    expect(ctxText).toContain('acme-workspace-web');

    const callRes = harness.handleJsonRpc({
      jsonrpc: '2.0',
      id: 4,
      method: 'tools/call',
      params: {
        name: 'emit_inline_anchor',
        arguments: {
          blockId: 'b_5',
          phrase: 'guest_project_ids array',
          kind: 'pushback',
          label: 'Premise risk',
          title: 'Client-side filtering leaks private projects',
          details: ['Server must filter /bootstrap before responding.'],
          codeChips: ['project_memberships'],
          targetLens: 'pushback',
        },
      },
    });

    expect((callRes.result as { isError: boolean }).isError).toBe(false);
    const items = harness.getState().augmentations;
    expect(items).toHaveLength(1);
    expect(items[0].surface).toBe('inline-anchor');
    expect((items[0] as InlineAnchorAugmentation).phrase).toBe('guest_project_ids array');
  });

  it('validates required tool arguments and rejects unknown tools cleanly', () => {
    const harness = createDefaultHarness();

    const missingField = harness.callTool({
      name: 'emit_pushback',
      arguments: { blockId: 'b_5' },
    });
    expect(missingField.ok).toBe(false);
    expect(missingField.error).toContain('required');

    const unknownTool = harness.callTool({
      name: 'rewrite_author_prose',
      arguments: { text: 'should never exist' },
    });
    expect(unknownTool.ok).toBe(false);
  });

  it('supports registering a custom domain plugin without touching editor internals', () => {
    const harness = createDefaultHarness();
    const sloPlugin: HarnessPlugin = {
      definition: {
        name: 'emit_slo_check',
        title: 'SLO Impact Check',
        description: 'Flags latency or availability budget risks.',
        surface: 'margin-anchor',
        lens: 'pushback',
        inputSchema: {
          type: 'object',
          properties: {
            blockId: { type: 'string' },
            title: { type: 'string' },
          },
          required: ['blockId', 'title'],
        },
      },
      execute(args, { source, makeId }) {
        return {
          items: [
            {
              id: makeId('slo'),
              toolName: 'emit_slo_check',
              surface: 'margin-anchor',
              lens: 'pushback',
              source,
              createdAt: Date.now(),
              blockId: String(args.blockId),
              severity: 'tradeoff',
              category: 'Latency SLO',
              title: String(args.title),
              challenge: 'Verify p95 budget under peak load.',
            },
          ],
        };
      },
    };

    harness.registerTool(sloPlugin);
    const res = harness.callTool({
      name: 'emit_slo_check',
      arguments: { blockId: 'b_2', title: 'Bootstrap query join p95 check' },
    });
    expect(res.ok).toBe(true);
    expect(harness.getState().augmentations[0].toolName).toBe('emit_slo_check');
  });

  it('runs the local zero-key engine across all 6 lenses on the starter narrative + system context', () => {
    const harness = createDefaultHarness();
    harness.setSnapshot(STARTER_SNAPSHOT);
    harness.setSystemContext(SAMPLE_SYSTEM_CONTEXT);

    const calls = generateLocalToolCalls(STARTER_SNAPSHOT, SAMPLE_SYSTEM_CONTEXT, [
      'delta',
      'migration',
      'pushback',
      'architecture',
      'tickets',
      'anchors',
    ]);
    const results = harness.callToolsBatch(calls);

    expect(results.length).toBeGreaterThanOrEqual(8);
    expect(results.every((r) => r.ok)).toBe(true);

    const state = harness.getState();
    const lenses = new Set(state.augmentations.map((a) => a.lens));
    expect(lenses.has('delta')).toBe(true);
    expect(lenses.has('migration')).toBe(true);
    expect(lenses.has('pushback')).toBe(true);
    expect(lenses.has('architecture')).toBe(true);
    expect(lenses.has('tickets')).toBe(true);
    expect(lenses.has('anchors')).toBe(true);

    const inlineAnchors = state.augmentations.filter(
      (a): a is InlineAnchorAugmentation => a.surface === 'inline-anchor'
    );
    expect(inlineAnchors.length).toBeGreaterThanOrEqual(4);
    // Every inline anchor phrase must exist verbatim (case-insensitive) in its target block
    for (const anchor of inlineAnchors) {
      const blk = STARTER_SNAPSHOT.blocks.find((b) => b.id === anchor.blockId);
      expect(blk).toBeDefined();
      expect(blk!.text.toLowerCase()).toContain(anchor.phrase.toLowerCase());
    }
  });

  it('adapts dynamically to a fresh custom feature narrative and custom system context', () => {
    const customSnapshot: DocumentSnapshot = {
      docId: 'custom-doc',
      title: 'Live Webhook Retry Dashboard',
      activeBlockId: 'b_2',
      wordCount: 42,
      updatedAt: Date.now(),
      blocks: [
        {
          id: 'b_1',
          index: 0,
          type: 'heading',
          level: 1,
          text: 'Live Webhook Retry Dashboard',
          wordCount: 4,
        },
        {
          id: 'b_2',
          index: 1,
          type: 'paragraph',
          text: 'We want WebhookLogsTable to show failed deliveries in real-time using polling and cache the payload for five minutes.',
          wordCount: 20,
        },
      ],
    };

    const customContext = {
      repoName: 'billing-hooks',
      summary: 'Webhook delivery pipeline',
      frontendUsage: 'WebhookLogsTable — paginated React table showing recent delivery attempts',
      backendApis: 'GET /api/v1/webhooks/deliveries — returns last 100 attempts',
      dataModels: 'webhook_deliveries (id, status, attempts)',
      updatedAt: Date.now(),
    };

    const harness = createDefaultHarness();
    const calls = generateLocalToolCalls(customSnapshot, customContext, [
      'delta',
      'migration',
      'pushback',
      'architecture',
      'tickets',
      'anchors',
    ]);
    const results = harness.callToolsBatch(calls);
    expect(results.every((r) => r.ok)).toBe(true);

    const anchors = harness
      .getState()
      .augmentations.filter((a): a is InlineAnchorAugmentation => a.surface === 'inline-anchor');
    expect(anchors.some((a) => a.phrase === 'WebhookLogsTable')).toBe(true);
  });
});
