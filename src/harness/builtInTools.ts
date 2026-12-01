import type {
  ArchitectureContractAugmentation,
  ArchitectureEdge,
  ArchitectureNode,
  ContractShape,
  DeltaChangeItem,
  ExistingSystemItem,
  HarnessPlugin,
  InlineAnchorAugmentation,
  InlineAnchorKind,
  LensKind,
  MigrationPlanAugmentation,
  MigrationStep,
  OwnerArea,
  PushbackAugmentation,
  SystemDeltaAugmentation,
  TicketSlice,
  WorkBreakdownAugmentation,
} from './types';
import { EditorHarness } from './harness';

const VALID_AREAS: OwnerArea[] = ['FE', 'BE', 'Infra', 'UX'];
const VALID_LENSES: LensKind[] = ['delta', 'migration', 'pushback', 'architecture', 'tickets', 'anchors'];

function coerceArea(val: unknown): OwnerArea {
  const s = String(val ?? 'BE');
  return VALID_AREAS.includes(s as OwnerArea) ? (s as OwnerArea) : 'BE';
}

/**
 * 1. Current State vs. Delta (`emit_system_delta`)
 */
export const emitSystemDeltaTool: HarnessPlugin = {
  definition: {
    name: 'emit_system_delta',
    title: 'Current State vs. Delta',
    description:
      'Project a glanceable breakdown of what already exists in the system (including what the frontend currently consumes/knows about) vs. what needs to be added, modified, or deprecated. Never alters author prose.',
    surface: 'margin-canvas',
    lens: 'delta',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Short 3-6 word summary headline' },
        summary: { type: 'string', description: 'One concise sentence summarizing the net system shift' },
        blockIds: { type: 'array', items: { type: 'string' }, description: 'Referenced block IDs' },
        alreadyThere: {
          type: 'array',
          description: 'Existing FE hooks/components, APIs, and data models already in place.',
          items: {
            type: 'object',
            properties: {
              area: { type: 'string', enum: ['FE', 'BE', 'Infra', 'UX'] },
              name: { type: 'string' },
              detail: { type: 'string' },
              ref: { type: 'string' },
            },
            required: ['area', 'name', 'detail'],
          },
        },
        needsToChange: {
          type: 'array',
          description: 'Concrete additions, modifications, or deprecations implied by the narrative.',
          items: {
            type: 'object',
            properties: {
              area: { type: 'string', enum: ['FE', 'BE', 'Infra', 'UX'] },
              name: { type: 'string' },
              changeType: { type: 'string', enum: ['add', 'modify', 'deprecate'] },
              detail: { type: 'string' },
              blockId: { type: 'string' },
            },
            required: ['area', 'name', 'changeType', 'detail'],
          },
        },
      },
      required: ['title', 'alreadyThere', 'needsToChange'],
    },
  },
  execute(args, { source, makeId }) {
    const rawAlready = Array.isArray(args.alreadyThere)
      ? (args.alreadyThere as Record<string, unknown>[])
      : [];
    const alreadyThere: ExistingSystemItem[] = rawAlready.slice(0, 10).map((it) => ({
      area: coerceArea(it.area),
      name: String(it.name ?? 'Component').slice(0, 64),
      detail: String(it.detail ?? '').slice(0, 180),
      ref: it.ref ? String(it.ref).slice(0, 64) : undefined,
    }));

    const rawDelta = Array.isArray(args.needsToChange)
      ? (args.needsToChange as Record<string, unknown>[])
      : [];
    const needsToChange: DeltaChangeItem[] = rawDelta.slice(0, 12).map((it) => {
      const ct = String(it.changeType ?? 'modify');
      const changeType: DeltaChangeItem['changeType'] =
        ct === 'add' || ct === 'deprecate' || ct === 'modify' ? ct : 'modify';
      return {
        area: coerceArea(it.area),
        name: String(it.name ?? 'Change').slice(0, 64),
        changeType,
        detail: String(it.detail ?? '').slice(0, 180),
        blockId: it.blockId ? String(it.blockId) : undefined,
      };
    });

    const item: SystemDeltaAugmentation = {
      id: makeId('delta'),
      toolName: 'emit_system_delta',
      surface: 'margin-canvas',
      lens: 'delta',
      source,
      createdAt: Date.now(),
      title: String(args.title).slice(0, 72),
      summary: String(args.summary ?? '').slice(0, 200),
      blockIds: Array.isArray(args.blockIds) ? args.blockIds.map(String) : [],
      alreadyThere,
      needsToChange,
    };

    return {
      items: [item],
      replaceTool: true,
      message: `Mapped ${alreadyThere.length} existing touchpoints vs. ${needsToChange.length} system deltas.`,
    };
  },
};

/**
 * 2. Migration Path (`emit_migration_plan`)
 */
export const emitMigrationPlanTool: HarnessPlugin = {
  definition: {
    name: 'emit_migration_plan',
    title: 'Migration Path',
    description:
      'Project a step-by-step visual phased rollout (schema expansion, dual-write/backfill, API & FE cutover, cleanup) so the team sees how the idea lands safely without downtime.',
    surface: 'margin-canvas',
    lens: 'migration',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Short rollout headline' },
        strategy: { type: 'string', description: 'e.g. "Expand-and-contract · zero downtime"' },
        steps: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              phase: { type: 'number' },
              label: { type: 'string' },
              kind: {
                type: 'string',
                enum: ['schema', 'dual-write', 'backfill', 'cutover', 'flag', 'cleanup'],
              },
              owner: { type: 'string', enum: ['FE', 'BE', 'Infra', 'UX'] },
              detail: { type: 'string' },
              rollbackSafe: { type: 'boolean' },
              blockId: { type: 'string' },
            },
            required: ['label', 'detail'],
          },
        },
      },
      required: ['title', 'steps'],
    },
  },
  execute(args, { source, makeId }) {
    const validKinds: MigrationStep['kind'][] = [
      'schema',
      'dual-write',
      'backfill',
      'cutover',
      'flag',
      'cleanup',
    ];
    const rawSteps = Array.isArray(args.steps) ? (args.steps as Record<string, unknown>[]) : [];
    const steps: MigrationStep[] = rawSteps.slice(0, 8).map((s, idx) => ({
      phase: Number(s.phase ?? idx + 1),
      label: String(s.label ?? `Phase ${idx + 1}`).slice(0, 56),
      kind: validKinds.includes(s.kind as MigrationStep['kind'])
        ? (s.kind as MigrationStep['kind'])
        : 'cutover',
      owner: coerceArea(s.owner),
      detail: String(s.detail ?? '').slice(0, 190),
      rollbackSafe: s.rollbackSafe !== false,
      blockId: s.blockId ? String(s.blockId) : undefined,
    }));

    const item: MigrationPlanAugmentation = {
      id: makeId('mig'),
      toolName: 'emit_migration_plan',
      surface: 'margin-canvas',
      lens: 'migration',
      source,
      createdAt: Date.now(),
      title: String(args.title).slice(0, 72),
      strategy: String(args.strategy ?? 'Phased zero-downtime rollout').slice(0, 80),
      steps,
    };

    return {
      items: [item],
      replaceTool: true,
      message: `Projected ${steps.length}-phase migration path ("${item.title}").`,
    };
  },
};

/**
 * 3. Premise Pushback & Hypotheticals (`emit_pushback`)
 */
export const emitPushbackTool: HarnessPlugin = {
  definition: {
    name: 'emit_pushback',
    title: 'Premise Pushback & Hypothetical',
    description:
      'Candidly challenge a weak premise, hidden edge case, or architectural trade-off beside a specific block, optionally including a simulated hypothetical ("what breaks if we do this?") and sharp deepening questions. Never rewrites prose.',
    surface: 'margin-anchor',
    lens: 'pushback',
    inputSchema: {
      type: 'object',
      properties: {
        blockId: { type: 'string', description: 'Block ID where the premise appears' },
        relatedBlockId: { type: 'string', description: 'Optional second block creating tension' },
        severity: { type: 'string', enum: ['question', 'tradeoff', 'risk'] },
        category: { type: 'string', description: 'Short tag like "Security Leak" or "Default Flip"' },
        title: { type: 'string', description: 'Crisp headline challenging the premise' },
        challenge: { type: 'string', description: 'Concise 1-2 sentence candid pushback' },
        hypothetical: {
          type: 'object',
          description: 'Simulated what-if outcome if the current premise ships as-is.',
          properties: {
            premise: { type: 'string' },
            breaksOrChanges: { type: 'array', items: { type: 'string' } },
          },
          required: ['premise', 'breaksOrChanges'],
        },
        questions: {
          type: 'array',
          items: { type: 'string' },
          description: '1-3 sharp deepening questions the author can click to pin',
        },
      },
      required: ['blockId', 'title', 'challenge'],
    },
  },
  execute(args, { source, makeId }) {
    const severity =
      args.severity === 'risk' || args.severity === 'tradeoff' || args.severity === 'question'
        ? args.severity
        : 'tradeoff';

    let hypothetical: PushbackAugmentation['hypothetical'];
    if (args.hypothetical && typeof args.hypothetical === 'object') {
      const h = args.hypothetical as Record<string, unknown>;
      const breaks = Array.isArray(h.breaksOrChanges)
        ? h.breaksOrChanges.map(String).slice(0, 4)
        : [];
      if (h.premise && breaks.length > 0) {
        hypothetical = {
          premise: String(h.premise).slice(0, 140),
          breaksOrChanges: breaks.map((b) => b.slice(0, 140)),
        };
      }
    }

    const item: PushbackAugmentation = {
      id: makeId('push'),
      toolName: 'emit_pushback',
      surface: 'margin-anchor',
      lens: 'pushback',
      source,
      createdAt: Date.now(),
      blockId: String(args.blockId),
      relatedBlockId: args.relatedBlockId ? String(args.relatedBlockId) : undefined,
      severity,
      category: String(args.category ?? 'Premise Check').slice(0, 28),
      title: String(args.title).slice(0, 72),
      challenge: String(args.challenge).slice(0, 260),
      hypothetical,
      questions: Array.isArray(args.questions)
        ? args.questions.map((q) => String(q).slice(0, 110)).slice(0, 3)
        : undefined,
    };

    return {
      items: [item],
      message: `Pinned ${severity} pushback "${item.title}" at ${item.blockId}.`,
    };
  },
};

/**
 * 4. Rough API Contracts & Architecture Sketch (`emit_architecture_contract`)
 */
export const emitArchitectureContractTool: HarnessPlugin = {
  definition: {
    name: 'emit_architecture_contract',
    title: 'Rough API Contracts & Architecture Sketch',
    description:
      'Surface scannable rough API contracts (HTTP endpoints, events, FE state touches) alongside a lightweight visual architecture/data-flow diagram early in the narrative.',
    surface: 'margin-canvas',
    lens: 'architecture',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        summary: { type: 'string' },
        contracts: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              kind: { type: 'string', enum: ['http', 'event', 'fe-state'] },
              name: { type: 'string' },
              status: { type: 'string', enum: ['new', 'modified'] },
              requestOrInput: { type: 'string' },
              responseOrOutput: { type: 'string' },
              feTouchpoint: { type: 'string' },
              blockId: { type: 'string' },
            },
            required: ['kind', 'name'],
          },
        },
        nodes: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              label: { type: 'string' },
              layer: { type: 'string', enum: ['fe', 'api', 'service', 'data'] },
              isChanged: { type: 'boolean' },
            },
            required: ['id', 'label', 'layer'],
          },
        },
        edges: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              from: { type: 'string' },
              to: { type: 'string' },
              label: { type: 'string' },
              isNew: { type: 'boolean' },
            },
            required: ['from', 'to', 'label'],
          },
        },
      },
      required: ['title', 'contracts'],
    },
  },
  execute(args, { source, makeId }) {
    const rawContracts = Array.isArray(args.contracts)
      ? (args.contracts as Record<string, unknown>[])
      : [];
    const contracts: ContractShape[] = rawContracts.slice(0, 8).map((c) => {
      const k = String(c.kind ?? 'http');
      const kind: ContractShape['kind'] =
        k === 'event' || k === 'fe-state' || k === 'http' ? k : 'http';
      return {
        kind,
        name: String(c.name ?? 'Contract').slice(0, 72),
        status: c.status === 'new' ? 'new' : 'modified',
        requestOrInput: c.requestOrInput ? String(c.requestOrInput).slice(0, 140) : undefined,
        responseOrOutput: c.responseOrOutput ? String(c.responseOrOutput).slice(0, 140) : undefined,
        feTouchpoint: c.feTouchpoint ? String(c.feTouchpoint).slice(0, 80) : undefined,
        blockId: c.blockId ? String(c.blockId) : undefined,
      };
    });

    const rawNodes = Array.isArray(args.nodes) ? (args.nodes as Record<string, unknown>[]) : [];
    const validLayers: ArchitectureNode['layer'][] = ['fe', 'api', 'service', 'data'];
    const nodes: ArchitectureNode[] = rawNodes.slice(0, 8).map((n, idx) => ({
      id: String(n.id ?? `n_${idx + 1}`),
      label: String(n.label ?? `Node ${idx + 1}`).slice(0, 32),
      layer: validLayers.includes(n.layer as ArchitectureNode['layer'])
        ? (n.layer as ArchitectureNode['layer'])
        : 'service',
      isChanged: Boolean(n.isChanged),
    }));

    const rawEdges = Array.isArray(args.edges) ? (args.edges as Record<string, unknown>[]) : [];
    const edges: ArchitectureEdge[] = rawEdges.slice(0, 12).map((e) => ({
      from: String(e.from),
      to: String(e.to),
      label: String(e.label ?? '').slice(0, 36),
      isNew: Boolean(e.isNew),
    }));

    const item: ArchitectureContractAugmentation = {
      id: makeId('arch'),
      toolName: 'emit_architecture_contract',
      surface: 'margin-canvas',
      lens: 'architecture',
      source,
      createdAt: Date.now(),
      title: String(args.title).slice(0, 72),
      summary: String(args.summary ?? '').slice(0, 180),
      contracts,
      nodes,
      edges,
    };

    return {
      items: [item],
      replaceTool: true,
      message: `Sketched ${contracts.length} rough contracts and ${nodes.length} architecture nodes.`,
    };
  },
};

/**
 * 5. Epic / Jira Ticket Breakdown (`emit_work_breakdown`)
 */
export const emitWorkBreakdownTool: HarnessPlugin = {
  definition: {
    name: 'emit_work_breakdown',
    title: 'Epic & Ticket Breakdown',
    description:
      'Slice the narrative into a logical epic and sequenced Jira-style tickets with owner area badges (FE/BE/Infra/UX), size estimates, and dependency edges.',
    surface: 'margin-canvas',
    lens: 'tickets',
    inputSchema: {
      type: 'object',
      properties: {
        epicKey: { type: 'string', description: 'Short epic key (e.g. "ACL-100")' },
        epicTitle: { type: 'string', description: 'Epic title' },
        tickets: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              title: { type: 'string' },
              area: { type: 'string', enum: ['FE', 'BE', 'Infra', 'UX'] },
              size: { type: 'string', enum: ['XS', 'S', 'M', 'L'] },
              phase: { type: 'number' },
              dependsOn: { type: 'array', items: { type: 'string' } },
              summary: { type: 'string' },
              blockId: { type: 'string' },
            },
            required: ['id', 'title', 'area'],
          },
        },
      },
      required: ['epicTitle', 'tickets'],
    },
  },
  execute(args, { source, makeId }) {
    const validSizes: TicketSlice['size'][] = ['XS', 'S', 'M', 'L'];
    const rawTickets = Array.isArray(args.tickets)
      ? (args.tickets as Record<string, unknown>[])
      : [];
    const tickets: TicketSlice[] = rawTickets.slice(0, 10).map((t, idx) => ({
      id: String(t.id ?? `T-${idx + 1}`).slice(0, 16),
      title: String(t.title ?? `Ticket ${idx + 1}`).slice(0, 68),
      area: coerceArea(t.area),
      size: validSizes.includes(t.size as TicketSlice['size'])
        ? (t.size as TicketSlice['size'])
        : 'M',
      phase: Math.max(1, Number(t.phase ?? 1)),
      dependsOn: Array.isArray(t.dependsOn) ? t.dependsOn.map(String).slice(0, 4) : [],
      summary: String(t.summary ?? '').slice(0, 160),
      blockId: t.blockId ? String(t.blockId) : undefined,
    }));

    const item: WorkBreakdownAugmentation = {
      id: makeId('epic'),
      toolName: 'emit_work_breakdown',
      surface: 'margin-canvas',
      lens: 'tickets',
      source,
      createdAt: Date.now(),
      epicKey: String(args.epicKey ?? 'IDEA-100').slice(0, 18),
      epicTitle: String(args.epicTitle).slice(0, 72),
      tickets,
    };

    return {
      items: [item],
      replaceTool: true,
      message: `Generated epic ${item.epicKey} with ${tickets.length} sequenced tickets.`,
    };
  },
};

/**
 * 6. Inline Hover/Click Highlights (`emit_inline_anchor`)
 * Uses non-destructive ProseMirror decorations—NEVER mutates the author's text!
 */
export const emitInlineAnchorTool: HarnessPlugin = {
  definition: {
    name: 'emit_inline_anchor',
    title: 'Inline Hover/Click Highlight',
    description:
      'Attach a subtle hoverable & clickable highlight over an exact phrase in the prose (via ProseMirror decorations—never mutating text) that opens a crisp detail popover linking to the matching margin lens.',
    surface: 'inline-anchor',
    lens: 'anchors',
    inputSchema: {
      type: 'object',
      properties: {
        blockId: { type: 'string', description: 'Block ID containing the exact phrase' },
        phrase: { type: 'string', description: 'Exact short phrase in the block to highlight' },
        kind: {
          type: 'string',
          enum: ['existing-fe', 'delta', 'contract', 'pushback', 'migration', 'ticket'],
        },
        label: { type: 'string', description: 'Short 2-3 word badge (e.g. "FE currently uses")' },
        title: { type: 'string', description: 'Crisp popover headline' },
        details: {
          type: 'array',
          items: { type: 'string' },
          description: '1-3 concise bullet points shown on hover/click',
        },
        codeChips: {
          type: 'array',
          items: { type: 'string' },
          description: 'Optional identifiers, hooks, endpoints, or columns',
        },
        targetLens: {
          type: 'string',
          enum: ['delta', 'migration', 'pushback', 'architecture', 'tickets', 'anchors'],
        },
      },
      required: ['blockId', 'phrase', 'kind', 'title', 'details'],
    },
  },
  execute(args, { source, makeId }) {
    const validKinds: InlineAnchorKind[] = [
      'existing-fe',
      'delta',
      'contract',
      'pushback',
      'migration',
      'ticket',
    ];
    const kind: InlineAnchorKind = validKinds.includes(args.kind as InlineAnchorKind)
      ? (args.kind as InlineAnchorKind)
      : 'delta';

    const targetLens = VALID_LENSES.includes(args.targetLens as LensKind)
      ? (args.targetLens as LensKind)
      : kind === 'existing-fe' || kind === 'delta'
        ? 'delta'
        : kind === 'contract'
          ? 'architecture'
          : kind === 'pushback'
            ? 'pushback'
            : kind === 'migration'
              ? 'migration'
              : 'tickets';

    const details = Array.isArray(args.details)
      ? args.details.map((d) => String(d).slice(0, 160)).slice(0, 4)
      : [String(args.details ?? '')];

    const item: InlineAnchorAugmentation = {
      id: makeId('anchor'),
      toolName: 'emit_inline_anchor',
      surface: 'inline-anchor',
      lens: 'anchors',
      source,
      createdAt: Date.now(),
      blockId: String(args.blockId),
      phrase: String(args.phrase).slice(0, 96),
      kind,
      label: String(args.label ?? kind).slice(0, 28),
      title: String(args.title).slice(0, 72),
      details,
      codeChips: Array.isArray(args.codeChips)
        ? args.codeChips.map((c) => String(c).slice(0, 64)).slice(0, 4)
        : undefined,
      targetLens,
    };

    return {
      items: [item],
      message: `Highlighted "${item.phrase}" in ${item.blockId} (${item.kind}).`,
    };
  },
};

export function createDefaultHarness(): EditorHarness {
  const harness = new EditorHarness();
  harness.registerTool(emitSystemDeltaTool);
  harness.registerTool(emitMigrationPlanTool);
  harness.registerTool(emitPushbackTool);
  harness.registerTool(emitArchitectureContractTool);
  harness.registerTool(emitWorkBreakdownTool);
  harness.registerTool(emitInlineAnchorTool);
  return harness;
}
