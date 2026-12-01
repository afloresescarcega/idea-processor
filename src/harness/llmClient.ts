import type {
  DocumentBlock,
  DocumentSnapshot,
  LensKind,
  LlmConfig,
  McpToolCall,
  McpToolDefinition,
  OwnerArea,
  SystemContext,
} from './types';

function parseContextLines(raw: string | undefined): Array<{ name: string; detail: string }> {
  if (!raw?.trim()) return [];
  return raw
    .split('\n')
    .map((line) => line.replace(/^[-*•]\s*/, '').trim())
    .filter(Boolean)
    .map((line) => {
      const sepMatch = line.match(/^([^—–:]+?)\s*(?:—|–|:)\s+(.+)$/);
      if (sepMatch) {
        return { name: sepMatch[1].trim(), detail: sepMatch[2].trim() };
      }
      const firstToken = line.split(/\s+/).slice(0, 3).join(' ');
      return { name: firstToken, detail: line };
    });
}

function findBlockMatching(blocks: DocumentBlock[], pattern: RegExp): DocumentBlock | undefined {
  return blocks.find((b) => {
    const voiceText = (b.voiceBlobs ?? []).map((v) => v.transcript).join(' ');
    return pattern.test(`${b.text} ${voiceText}`);
  });
}

function extractExactPhrase(block: DocumentBlock, candidates: RegExp[]): string | null {
  for (const re of candidates) {
    const m = block.text.match(re);
    if (m && m[0]) return m[0];
  }
  return null;
}

function slugPrefix(title: string): string {
  const letters = title
    .replace(/[^a-zA-Z\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3)
    .slice(0, 3)
    .map((w) => w[0].toUpperCase())
    .join('');
  return letters.length >= 2 ? letters : 'IDEA';
}

/**
 * Local zero-API-key analyzer that reads BOTH the live document snapshot
 * (including inline Voice Blob transcripts) and the attached SystemContext,
 * emitting standard MCP Tool Calls across all 6 Idea Processor lenses.
 */
export function generateLocalToolCalls(
  snapshot: DocumentSnapshot,
  systemContext: SystemContext | null,
  enabledLenses: LensKind[]
): McpToolCall[] {
  const calls: McpToolCall[] = [];
  const blocks = snapshot.blocks.filter(
    (b) => b.text.trim().length > 0 || (b.voiceBlobs?.length ?? 0) > 0
  );
  if (blocks.length === 0) return calls;

  const lensSet = new Set(enabledLenses);
  const fullText = blocks
    .map((b) => [b.text, ...(b.voiceBlobs ?? []).map((v) => v.transcript)].join(' '))
    .join('\n');

  const feContextItems = parseContextLines(systemContext?.frontendUsage);
  const apiContextItems = parseContextLines(systemContext?.backendApis);
  const dataContextItems = parseContextLines(systemContext?.dataModels);

  // Domain signal detection (works on both the starter narrative and fresh feature docs)
  const hasGuestOrAcl = /\b(guest|permission|role|invite only|visibility|acl|access|rbac)\b/i.test(fullText);
  const hasFrontendFilterShortcut =
    /\b(filter.{0,40}frontend|client[- ]side filter|guest_project_ids|array on \w+|avoid rewriting.{0,30}backend)\b/i.test(
      fullText
    );
  const hasDefaultFlip =
    /\b(default to|flip existing|switch.{0,25}default|on monday|cut over all)\b/i.test(fullText);
  const hasAutoDowngradeOrExpiry =
    /\b(auto[- ]?downgrade|expire|expir\w+|30 days|inactivity|auto[- ]?revoke|auto[- ]?delete)\b/i.test(
      fullText
    );
  const hasAuditOrEvent = /\b(audit|log|webhook|event|track|compliance|security)\b/i.test(fullText);
  const hasDeepLinkOrUx = /\b(deep[- ]?link|redirect|locked|request access|empty state|404|modal|header|sidebar)\b/i.test(
    fullText
  );
  const hasBillingOrQuota = /\b(billing|seat|pricing|quota|cap|spend|upgrade|plan|stripe)\b/i.test(fullText);
  const hasCacheOrSync = /\b(cache|sync|real[- ]?time|websocket|polling|queue|async)\b/i.test(fullText);

  const bodyBlocks = blocks.filter((b) => b.type !== 'heading');
  const searchBlocks = bodyBlocks.length > 0 ? bodyBlocks : blocks;
  const firstBodyBlock = searchBlocks[0];
  const lastBodyBlock = searchBlocks[searchBlocks.length - 1];

  const shortcutBlock =
    findBlockMatching(searchBlocks, /\b(guest_project_ids|filter.{0,35}frontend|client[- ]side|array on)\b/i) ??
    firstBodyBlock;
  const defaultFlipBlock =
    findBlockMatching(searchBlocks, /\b(default to|flip existing|on monday|auto[- ]?downgrade|30 days)\b/i) ??
    lastBodyBlock;
  const visibilityBlock =
    findBlockMatching(searchBlocks, /\b(visibility toggle|invite only|external guest|viewer|commenter)\b/i) ??
    firstBodyBlock;
  const auditBlock =
    findBlockMatching(searchBlocks, /\b(audit|security|deep[- ]?link|ProjectHeader|redirect)\b/i) ??
    lastBodyBlock;
  const voiceBlock = searchBlocks.find((b) => (b.voiceBlobs?.length ?? 0) > 0);

  // ---------------------------------------------------------------------------
  // 1. Current State vs. Delta (`emit_system_delta`)
  // ---------------------------------------------------------------------------
  if (lensSet.has('delta')) {
    const alreadyThere: Array<{ area: OwnerArea; name: string; detail: string; ref?: string }> = [];

    feContextItems.slice(0, 3).forEach((item) => {
      alreadyThere.push({ area: 'FE', name: item.name, detail: item.detail });
    });
    apiContextItems.slice(0, 2).forEach((item) => {
      alreadyThere.push({ area: 'BE', name: item.name, detail: item.detail });
    });
    dataContextItems.slice(0, 2).forEach((item) => {
      alreadyThere.push({ area: 'Infra', name: item.name, detail: item.detail });
    });

    if (alreadyThere.length === 0) {
      alreadyThere.push(
        {
          area: 'FE',
          name: 'Current UI Shell',
          detail: 'No system context attached yet—open System Context in the toolbar to ground FE hooks & APIs.',
        },
        {
          area: 'BE',
          name: 'Existing API Surface',
          detail: 'Assumes baseline REST endpoints and workspace-level auth until codebase manifest is provided.',
        }
      );
    }

    const needsToChange: Array<{
      area: OwnerArea;
      name: string;
      changeType: 'add' | 'modify' | 'deprecate';
      detail: string;
      blockId?: string;
    }> = [];

    if (hasGuestOrAcl) {
      needsToChange.push(
        {
          area: 'BE',
          name: 'project_memberships table & projects.visibility',
          changeType: 'add',
          detail:
            'Normalized join table (project_id, user_id, role: viewer|commenter|editor) + visibility enum instead of array columns.',
          blockId: shortcutBlock.id,
        },
        {
          area: 'BE',
          name: 'GET /api/v1/workspaces/:id/bootstrap',
          changeType: 'modify',
          detail:
            'Filter projects server-side by effective membership and include visibility + effectiveRole per project.',
          blockId: firstBodyBlock.id,
        },
        {
          area: 'FE',
          name: 'SidebarProjectList & ProjectHeader',
          changeType: 'modify',
          detail:
            'Render Invite Only lock badge, guest role pill, and admin visibility toggle driven by server-scoped bootstrap data.',
          blockId: visibilityBlock.id,
        },
        {
          area: 'FE',
          name: 'InviteMemberModal.tsx',
          changeType: 'modify',
          detail:
            'Add workspace-member vs. project-guest mode, target project picker, and viewer/commenter role selector.',
          blockId: shortcutBlock.id,
        }
      );
    } else {
      needsToChange.push(
        {
          area: 'BE',
          name: 'Domain Schema & Validation Layer',
          changeType: 'add',
          detail: `Introduce core data model and server-side guards for "${snapshot.title.slice(0, 42)}".`,
          blockId: firstBodyBlock.id,
        },
        {
          area: 'FE',
          name: 'Client State & Entry Controls',
          changeType: 'modify',
          detail: 'Hydrate new capability flags in frontend store and expose primary user controls.',
          blockId: visibilityBlock.id,
        }
      );
    }

    if (hasDeepLinkOrUx || voiceBlock) {
      needsToChange.push({
        area: 'UX',
        name: 'LockedProjectGate (deep-link fallback)',
        changeType: 'add',
        detail:
          'Graceful 403 locked state showing project owner name on Invite Only deep links—avoids 404 confusion or redirect loops.',
        blockId: voiceBlock?.id ?? auditBlock.id,
      });
    }

    if (hasAuditOrEvent) {
      needsToChange.push({
        area: 'Infra',
        name: 'Audit Event Stream (guest & visibility)',
        changeType: 'add',
        detail:
          'Emit structured audit_events for guest invites, role changes, and visibility flips for enterprise security exports.',
        blockId: auditBlock.id,
      });
    }

    if (hasBillingOrQuota) {
      needsToChange.push({
        area: 'BE',
        name: 'Seat / Quota Metering Hook',
        changeType: 'modify',
        detail: 'Distinguish external guests from billable workspace seats during invite & promotion flows.',
        blockId: defaultFlipBlock.id,
      });
    }

    calls.push({
      name: 'emit_system_delta',
      source: 'local',
      arguments: {
        title: hasGuestOrAcl ? 'Workspace-Flat → Project-Scoped ACL' : 'Current System vs. Proposed Delta',
        summary: hasGuestOrAcl
          ? 'Frontend currently assumes every workspace member sees every project via /bootstrap; moving access control server-side touches 4 surfaces.'
          : `Grounded against ${systemContext?.repoName || 'current workspace context'} (${alreadyThere.length} existing touchpoints, ${needsToChange.length} deltas).`,
        blockIds: [firstBodyBlock.id, shortcutBlock.id, auditBlock.id],
        alreadyThere,
        needsToChange,
      },
    });
  }

  // ---------------------------------------------------------------------------
  // 2. Migration Path (`emit_migration_plan`)
  // ---------------------------------------------------------------------------
  if (lensSet.has('migration')) {
    const steps = hasGuestOrAcl
      ? [
          {
            phase: 1,
            label: 'Expand schema (backward-compatible)',
            kind: 'schema',
            owner: 'BE',
            detail:
              'Add nullable projects.visibility (default "workspace_open") and create indexed project_memberships table. Zero impact on live reads.',
            rollbackSafe: true,
            blockId: shortcutBlock.id,
          },
          {
            phase: 2,
            label: 'Backfill & dual-check AuthZ guard',
            kind: 'backfill',
            owner: 'BE',
            detail:
              'Backfill existing project creators as project owners; deploy requireProjectAccess() in shadow-log mode under acl_project_v1 flag.',
            rollbackSafe: true,
            blockId: firstBodyBlock.id,
          },
          {
            phase: 3,
            label: 'Server-filtered /bootstrap & FE cutover',
            kind: 'cutover',
            owner: 'FE',
            detail:
              'Enforce server filtering on /bootstrap and GET /projects/:id; enable InviteMemberModal guest mode, ProjectHeader toggle, and LockedProjectGate.',
            rollbackSafe: true,
            blockId: visibilityBlock.id,
          },
          {
            phase: 4,
            label: 'Opt-in default policy & audit cleanup',
            kind: 'cleanup',
            owner: 'Infra',
            detail:
              'Let enterprise admins opt into "Invite Only by default" per workspace (no sudden Monday flip); remove legacy flat-visibility branch.',
            rollbackSafe: false,
            blockId: defaultFlipBlock.id,
          },
        ]
      : [
          {
            phase: 1,
            label: 'Expand data model safely',
            kind: 'schema',
            owner: 'BE',
            detail: 'Add additive columns/tables with backward-compatible defaults before any client changes.',
            rollbackSafe: true,
            blockId: firstBodyBlock.id,
          },
          {
            phase: 2,
            label: 'Dual-write & feature-flagged API',
            kind: 'dual-write',
            owner: 'BE',
            detail: 'Serve both legacy and new response fields behind a workspace rollout flag.',
            rollbackSafe: true,
            blockId: shortcutBlock.id,
          },
          {
            phase: 3,
            label: 'Frontend cutover & edge-state UX',
            kind: 'cutover',
            owner: 'FE',
            detail: 'Switch UI components to consume the new contract with graceful fallback states.',
            rollbackSafe: true,
            blockId: auditBlock.id,
          },
          {
            phase: 4,
            label: 'Telemetry check & deprecate legacy path',
            kind: 'cleanup',
            owner: 'Infra',
            detail: 'Confirm zero fallback hits over 7 days, then drop deprecated columns/guards.',
            rollbackSafe: false,
            blockId: lastBodyBlock.id,
          },
        ];

    calls.push({
      name: 'emit_migration_plan',
      source: 'local',
      arguments: {
        title: hasGuestOrAcl ? 'Zero-Downtime Project ACL Rollout' : 'Phased Rollout & Cutover Path',
        strategy: 'Expand-and-contract · feature-flagged · rollback-safe through Phase 3',
        steps,
      },
    });
  }

  // ---------------------------------------------------------------------------
  // 3. Premise Pushback & Hypotheticals (`emit_pushback`)
  // ---------------------------------------------------------------------------
  if (lensSet.has('pushback')) {
    if (hasFrontendFilterShortcut) {
      calls.push({
        name: 'emit_pushback',
        source: 'local',
        arguments: {
          blockId: shortcutBlock.id,
          relatedBlockId: firstBodyBlock.id,
          severity: 'risk',
          category: 'Security & Data Leak',
          title: 'Frontend filtering still leaks every private project',
          challenge:
            'Filtering SidebarProjectList in React while leaving /bootstrap unchanged sends private project IDs and titles over the wire to external guests—and a guest_project_ids array resists indexed queries and audit trails.',
          hypothetical: {
            premise: 'We ship guest_project_ids + client-side filtering in v1',
            breaksOrChanges: [
              'External guests inspect GET /workspaces/:id/bootstrap in DevTools and see confidential M&A/roadmap titles',
              'Direct GET /projects/:id requests still return 200 unless server-side authz runs anyway',
              'Promoting a guest to full member later leaves stale array entries unless cleaned up everywhere',
            ],
          },
          questions: [
            'Use a lightweight project_memberships join table from day one?',
            'Keep /bootstrap server-filtered and leave legacy routes untouched behind middleware?',
          ],
        },
      });
    }

    if (hasDefaultFlip) {
      calls.push({
        name: 'emit_pushback',
        source: 'local',
        arguments: {
          blockId: defaultFlipBlock.id,
          relatedBlockId: visibilityBlock.id,
          severity: 'tradeoff',
          category: 'Default Flip',
          title: 'Flipping new projects to Invite Only breaks team flow',
          challenge:
            'Changing default visibility across existing workspaces on Monday interrupts teammates who expect new projects to be open when shared in Slack.',
          hypothetical: {
            premise: 'All new projects flip to Invite Only by default on Monday',
            breaksOrChanges: [
              'Internal colleagues hit locked screens on routine Slack links',
              'Support queue spikes with "I cannot see my teammate’s project in the sidebar"',
              'Admins have to manually unlock internal projects one by one',
            ],
          },
          questions: [
            'Keep Workspace Open as default and add a workspace-level policy toggle for Enterprise?',
            'Default to Invite Only strictly when an external guest is added?',
          ],
        },
      });
    }

    if (hasAutoDowngradeOrExpiry) {
      calls.push({
        name: 'emit_pushback',
        source: 'local',
        arguments: {
          blockId: defaultFlipBlock.id,
          severity: 'question',
          category: 'UX Surprise',
          title: 'Silent 30-day downgrade can break active reviews',
          challenge:
            'Auto-downgrading guests after 30 days of inactivity adds a scheduled worker and can strip comment access right before a monthly client sign-off.',
          hypothetical: {
            premise: 'Guests silently drop to read-only after 30 days idle',
            breaksOrChanges: [
              'External stakeholders see disabled comment boxes without knowing why',
              'Requires tracking last_active_at per guest + sending pre-downgrade warning emails',
            ],
          },
          questions: [
            'Defer auto-expiry to v2 and show an "Inactive 30d" badge in the admin member list first?',
            'Send a 7-day warning email to the inviting project lead before downgrading?',
          ],
        },
      });
    }

    if (hasCacheOrSync) {
      const cacheBlock =
        findBlockMatching(blocks, /\b(cache|sync|real[- ]?time|websocket|polling|queue|async)\b/i) ??
        firstBodyBlock;
      calls.push({
        name: 'emit_pushback',
        source: 'local',
        arguments: {
          blockId: cacheBlock.id,
          severity: 'tradeoff',
          category: 'State Consistency',
          title: 'Check invalidation path for cached or async state',
          challenge:
            'Adding caching or async sync introduces stale-read windows right after mutations—make sure permission revocations or writes bypass stale client state.',
          hypothetical: {
            premise: 'Cached responses serve stale state for 5 minutes after a write',
            breaksOrChanges: [
              'Users see conflicting states across tabs immediately after saving',
              'Revoked access can remain usable until TTL expires',
            ],
          },
          questions: [
            'Should mutations return the updated entity and optimistically patch the store?',
            'Do we need an explicit cache-bust or version tag on high-risk reads?',
          ],
        },
      });
    }

    // Always ensure at least one thoughtful pushback card on any custom draft
    if (!calls.some((c) => c.name === 'emit_pushback')) {
      const targetBlock = blocks.find((b) => b.id === snapshot.activeBlockId) ?? lastBodyBlock;
      calls.push({
        name: 'emit_pushback',
        source: 'local',
        arguments: {
          blockId: targetBlock.id,
          severity: 'question',
          category: 'Premise Stress-Test',
          title: 'What is the sharpest edge case if v1 ships tomorrow?',
          challenge:
            'Your narrative sets up the happy path cleanly—pressure-test failure states, rollback paths, and existing users whose workflow changes on day one.',
          hypothetical: {
            premise: 'We ship the current draft without explicit fallback states',
            breaksOrChanges: [
              'Existing frontend consumers may receive unexpected null/enum values',
              'Users landing via older deep links or bookmarks could hit unhandled states',
            ],
          },
          questions: [
            'What breaks for an existing power user who never opts into this feature?',
            'Which single requirement can we cut from v1 without weakening the core premise?',
          ],
        },
      });
    }
  }

  // ---------------------------------------------------------------------------
  // 4. Rough API Contracts & Architecture Sketch (`emit_architecture_contract`)
  // ---------------------------------------------------------------------------
  if (lensSet.has('architecture')) {
    if (hasGuestOrAcl) {
      calls.push({
        name: 'emit_architecture_contract',
        source: 'local',
        arguments: {
          title: 'Project ACL Contracts & Data Flow',
          summary:
            'Thin server-side policy check sits in front of /bootstrap and project routes so FE stays simple and leak-free.',
          contracts: [
            {
              kind: 'http',
              name: 'GET /api/v1/workspaces/:id/bootstrap',
              status: 'modified',
              requestOrInput: 'Headers: Authorization + workspaceId',
              responseOrOutput:
                '{ workspace, memberRole, projects: [{ id, name, visibility, effectiveRole }] }',
              feTouchpoint: 'WorkspaceStore + SidebarProjectList.tsx',
              blockId: firstBodyBlock.id,
            },
            {
              kind: 'http',
              name: 'POST /api/v1/projects/:projectId/guests',
              status: 'new',
              requestOrInput: '{ email: string, role: "viewer" | "commenter" }',
              responseOrOutput: '{ inviteId, membershipStatus: "pending", expiresAt }',
              feTouchpoint: 'InviteMemberModal.tsx',
              blockId: shortcutBlock.id,
            },
            {
              kind: 'http',
              name: 'PATCH /api/v1/projects/:projectId/visibility',
              status: 'new',
              requestOrInput: '{ visibility: "workspace_open" | "invite_only" }',
              responseOrOutput: '{ projectId, visibility, updatedAt }',
              feTouchpoint: 'ProjectHeader.tsx',
              blockId: visibilityBlock.id,
            },
            {
              kind: 'event',
              name: 'project.guest.invited / project.visibility.changed',
              status: 'new',
              requestOrInput: '{ workspaceId, projectId, actorId, targetEmail?, nextVisibility? }',
              responseOrOutput: 'Persisted to audit_events table',
              feTouchpoint: 'Admin Audit Log',
              blockId: auditBlock.id,
            },
            {
              kind: 'fe-state',
              name: 'useWorkspaceAuth() → useProjectAccess(projectId)',
              status: 'modified',
              requestOrInput: 'projectId: string',
              responseOrOutput: '{ canView, canComment, canToggleVisibility, isGuest }',
              feTouchpoint: 'ProjectHeader, SidebarProjectList, LockedProjectGate',
              blockId: visibilityBlock.id,
            },
          ],
          nodes: [
            { id: 'fe_ui', label: 'Sidebar / Modal / Gate', layer: 'fe', isChanged: true },
            { id: 'fe_store', label: 'WorkspaceStore', layer: 'fe', isChanged: true },
            { id: 'api_gw', label: 'REST API + ACL Guard', layer: 'api', isChanged: true },
            { id: 'svc_acl', label: 'ProjectAccessService', layer: 'service', isChanged: true },
            { id: 'db_pg', label: 'projects + memberships', layer: 'data', isChanged: true },
            { id: 'db_audit', label: 'audit_events', layer: 'data', isChanged: false },
          ],
          edges: [
            { from: 'fe_ui', to: 'fe_store', label: 'useProjectAccess()', isNew: true },
            { from: 'fe_store', to: 'api_gw', label: 'GET /bootstrap · POST /guests', isNew: true },
            { from: 'api_gw', to: 'svc_acl', label: 'requireProjectAccess()', isNew: true },
            { from: 'svc_acl', to: 'db_pg', label: 'scoped JOIN query', isNew: true },
            { from: 'svc_acl', to: 'db_audit', label: 'emit audit event', isNew: true },
          ],
        },
      });
    } else {
      calls.push({
        name: 'emit_architecture_contract',
        source: 'local',
        arguments: {
          title: 'Rough Contracts & Component Flow',
          summary: `Early interface sketch inferred from "${snapshot.title.slice(0, 48)}".`,
          contracts: [
            {
              kind: 'http',
              name: 'POST /api/v1/feature-action',
              status: 'new',
              requestOrInput: '{ workspaceId, payload }',
              responseOrOutput: '{ id, status, updatedAt }',
              feTouchpoint: feContextItems[0]?.name ?? 'Primary Feature View',
              blockId: firstBodyBlock.id,
            },
            {
              kind: 'fe-state',
              name: feContextItems[0]?.name ?? 'FeatureStore Slice',
              status: 'modified',
              requestOrInput: 'Hydrated from workspace bootstrap',
              responseOrOutput: '{ items, loading, capabilities }',
              feTouchpoint: feContextItems[1]?.name ?? 'Workspace UI',
              blockId: lastBodyBlock.id,
            },
          ],
          nodes: [
            { id: 'fe_view', label: feContextItems[0]?.name.slice(0, 22) || 'Frontend UI', layer: 'fe', isChanged: true },
            { id: 'api_edge', label: 'API Route Handler', layer: 'api', isChanged: true },
            { id: 'svc_core', label: 'Domain Service', layer: 'service', isChanged: true },
            { id: 'db_store', label: dataContextItems[0]?.name.slice(0, 22) || 'Primary DB', layer: 'data', isChanged: true },
          ],
          edges: [
            { from: 'fe_view', to: 'api_edge', label: 'REST JSON', isNew: true },
            { from: 'api_edge', to: 'svc_core', label: 'validate & authorize', isNew: true },
            { from: 'svc_core', to: 'db_store', label: 'transactional write', isNew: true },
          ],
        },
      });
    }
  }

  // ---------------------------------------------------------------------------
  // 5. Epic / Jira Ticket Breakdown (`emit_work_breakdown`)
  // ---------------------------------------------------------------------------
  if (lensSet.has('tickets')) {
    const prefix = hasGuestOrAcl ? 'ACL' : slugPrefix(snapshot.title);

    const tickets = hasGuestOrAcl
      ? [
          {
            id: `${prefix}-101`,
            title: 'Schema: projects.visibility + project_memberships',
            area: 'BE',
            size: 'S',
            phase: 1,
            dependsOn: [],
            summary: 'Additive migration, composite indexes, and backfill script for existing project creators.',
            blockId: shortcutBlock.id,
          },
          {
            id: `${prefix}-102`,
            title: 'UX: LockedProjectGate, visibility toggle & guest chips',
            area: 'UX',
            size: 'S',
            phase: 1,
            dependsOn: [],
            summary: 'Define deep-link 403 locked state (with owner contact), sidebar lock icon, and role picker.',
            blockId: voiceBlock?.id ?? visibilityBlock.id,
          },
          {
            id: `${prefix}-103`,
            title: 'API: Server-filtered /bootstrap & requireProjectAccess',
            area: 'BE',
            size: 'M',
            phase: 2,
            dependsOn: [`${prefix}-101`],
            summary: 'Enforce project-level visibility server-side so private project titles never leak to guests.',
            blockId: firstBodyBlock.id,
          },
          {
            id: `${prefix}-104`,
            title: 'API: Guest invite & project visibility endpoints',
            area: 'BE',
            size: 'M',
            phase: 2,
            dependsOn: [`${prefix}-101`],
            summary: 'POST /projects/:id/guests (viewer|commenter) and PATCH /projects/:id/visibility + promotion cleanup.',
            blockId: visibilityBlock.id,
          },
          {
            id: `${prefix}-105`,
            title: 'FE: Sidebar badges, InviteMemberModal & LockedGate',
            area: 'FE',
            size: 'M',
            phase: 3,
            dependsOn: [`${prefix}-102`, `${prefix}-103`, `${prefix}-104`],
            summary: 'Wire useProjectAccess(), project-scoped invite flow, ProjectHeader toggle, and deep-link fallback.',
            blockId: shortcutBlock.id,
          },
          {
            id: `${prefix}-106`,
            title: 'Infra: Audit events & acl_project_v1 rollout flag',
            area: 'Infra',
            size: 'S',
            phase: 3,
            dependsOn: [`${prefix}-104`],
            summary: 'Emit project.guest.invited / visibility.changed events and staged workspace flag rollout.',
            blockId: auditBlock.id,
          },
        ]
      : [
          {
            id: `${prefix}-101`,
            title: 'Define UX flows & failure/empty states',
            area: 'UX',
            size: 'S',
            phase: 1,
            dependsOn: [],
            summary: 'Capture core interaction states and deep-link / error fallbacks before implementation.',
            blockId: firstBodyBlock.id,
          },
          {
            id: `${prefix}-102`,
            title: 'Additive schema & backend domain logic',
            area: 'BE',
            size: 'M',
            phase: 1,
            dependsOn: [],
            summary: 'Introduce backward-compatible data model and server-side validation.',
            blockId: shortcutBlock.id,
          },
          {
            id: `${prefix}-103`,
            title: 'Expose API endpoints & contract tests',
            area: 'BE',
            size: 'M',
            phase: 2,
            dependsOn: [`${prefix}-102`],
            summary: 'Implement endpoints and verify backward compatibility with existing frontend clients.',
            blockId: visibilityBlock.id,
          },
          {
            id: `${prefix}-104`,
            title: 'Frontend integration & state store updates',
            area: 'FE',
            size: 'M',
            phase: 3,
            dependsOn: [`${prefix}-101`, `${prefix}-103`],
            summary: 'Update components, client store, and interactive controls behind rollout flag.',
            blockId: auditBlock.id,
          },
          {
            id: `${prefix}-105`,
            title: 'Feature flag, metrics & staged rollout',
            area: 'Infra',
            size: 'S',
            phase: 3,
            dependsOn: [`${prefix}-103`],
            summary: 'Configure telemetry, alerts, and safe phased enablement.',
            blockId: lastBodyBlock.id,
          },
        ];

    calls.push({
      name: 'emit_work_breakdown',
      source: 'local',
      arguments: {
        epicKey: `${prefix}-100`,
        epicTitle: snapshot.title || 'Feature Rollout Epic',
        tickets,
      },
    });
  }

  // ---------------------------------------------------------------------------
  // 6. Inline Hover/Click Highlights (`emit_inline_anchor`)
  //    Non-destructive ProseMirror decorations on exact phrases in the text!
  // ---------------------------------------------------------------------------
  if (lensSet.has('anchors')) {
    const emittedPhrases = new Set<string>();
    const addAnchor = (
      block: DocumentBlock | undefined,
      phrasePatterns: RegExp[],
      payload: {
        kind: 'existing-fe' | 'delta' | 'contract' | 'pushback' | 'migration' | 'ticket';
        label: string;
        title: string;
        details: string[];
        codeChips?: string[];
        targetLens: LensKind;
      }
    ) => {
      if (!block) return;
      const phrase = extractExactPhrase(block, phrasePatterns);
      if (!phrase) return;
      const key = `${block.id}:${phrase.toLowerCase()}`;
      if (emittedPhrases.has(key)) return;
      emittedPhrases.add(key);

      calls.push({
        name: 'emit_inline_anchor',
        source: 'local',
        arguments: {
          blockId: block.id,
          phrase,
          ...payload,
        },
      });
    };

    // High-signal phrase anchors grounded in existing FE/BE context & risks
    addAnchor(
      findBlockMatching(searchBlocks, /\b(every internal project|sidebar|workspace)\b/i),
      [/every internal project/i, /the sidebar/i],
      {
        kind: 'existing-fe',
        label: 'FE currently consumes',
        title: 'Sidebar renders unfiltered workspace.projects[]',
        details: [
          'WorkspaceStore hydrates every non-archived project directly from /bootstrap.',
          'useWorkspaceAuth() currently only exposes flat role: "owner" | "member".',
        ],
        codeChips: ['SidebarProjectList.tsx', 'useWorkspaceAuth()', 'GET /workspaces/:id/bootstrap'],
        targetLens: 'delta',
      }
    );

    addAnchor(
      visibilityBlock,
      [/visibility toggle/i, /Invite Only/i, /external guest/i],
      {
        kind: 'contract',
        label: 'Rough contract',
        title: 'New project visibility & guest endpoints',
        details: [
          'PATCH /api/v1/projects/:id/visibility switches "workspace_open" ↔ "invite_only".',
          'POST /api/v1/projects/:id/guests creates scoped viewer/commenter membership.',
        ],
        codeChips: ['PATCH /projects/:id/visibility', 'POST /projects/:id/guests'],
        targetLens: 'architecture',
      }
    );

    addAnchor(
      shortcutBlock,
      [/guest_project_ids array/i, /filter the sidebar project list on the frontend/i, /client[- ]side filter\w*/i],
      {
        kind: 'pushback',
        label: 'Premise risk',
        title: 'Client-side filtering leaks private projects',
        details: [
          'External guests can inspect /bootstrap in DevTools and read every private project title.',
          'Normalized project_memberships join table keeps AuthZ server-enforced and auditable.',
        ],
        codeChips: ['project_memberships', 'requireProjectAccess()'],
        targetLens: 'pushback',
      }
    );

    addAnchor(
      findBlockMatching(searchBlocks, /\bInviteMemberModal\b/i),
      [/InviteMemberModal/i],
      {
        kind: 'delta',
        label: 'FE delta',
        title: 'InviteMemberModal currently workspace-only',
        details: [
          'Existing modal posts to POST /api/v1/workspaces/:id/invites with owner|member only.',
          'Needs project selector dropdown + viewer/commenter role chip when inviting external guests.',
        ],
        codeChips: ['InviteMemberModal.tsx', 'POST /projects/:id/guests'],
        targetLens: 'delta',
      }
    );

    addAnchor(
      defaultFlipBlock,
      [/default to Invite Only/i, /flip existing workspaces/i, /auto-downgrade guests/i],
      {
        kind: 'migration',
        label: 'Rollout caution',
        title: 'Avoid silent default flip on existing workspaces',
        details: [
          'Defaulting new projects to Invite Only breaks internal Slack link sharing overnight.',
          'Roll out as workspace-level opt-in policy in Phase 4 after server-side ACL stabilizes.',
        ],
        codeChips: ['Phase 4', 'acl_project_v1'],
        targetLens: 'migration',
      }
    );

    addAnchor(
      auditBlock,
      [/audit trail/i, /ProjectHeader/i, /broken redirect loop/i],
      {
        kind: 'ticket',
        label: 'Ticket slice',
        title: 'Maps to ACL-106 (Audit Events) & ACL-105 (UX Gate)',
        details: [
          'Reuses existing audit_events table with project.guest.invited & visibility.changed events.',
          'Deep-link 403 state renders LockedProjectGate with project owner contact.',
        ],
        codeChips: ['ACL-106', 'audit_events', 'ProjectHeader.tsx'],
        targetLens: 'tickets',
      }
    );

    // Dynamic context symbol matching for ANY custom document + custom SystemContext!
    const allContextSymbols = [...feContextItems, ...apiContextItems, ...dataContextItems]
      .map((item) => item.name.replace(/\(\)$/, '').trim())
      .filter((sym) => sym.length >= 4 && !sym.includes(' '));

    for (const sym of allContextSymbols) {
      if (emittedPhrases.size >= 7) break;
      const escaped = sym.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(escaped, 'i');
      const matchedBlock = searchBlocks.find((b) => re.test(b.text));
      if (matchedBlock) {
        const ctxEntry =
          feContextItems.find((i) => i.name.includes(sym)) ??
          apiContextItems.find((i) => i.name.includes(sym)) ??
          dataContextItems.find((i) => i.name.includes(sym));
        addAnchor(matchedBlock, [re], {
          kind: feContextItems.some((i) => i.name.includes(sym)) ? 'existing-fe' : 'delta',
          label: 'Codebase match',
          title: `Referenced existing symbol: ${sym}`,
          details: [
            ctxEntry?.detail ?? 'Matched directly from your attached System Context.',
            'Review impacted contracts and FE consumers before changing its shape.',
          ],
          codeChips: [sym],
          targetLens: 'delta',
        });
      }
    }
  }

  return calls;
}

function buildSystemPrompt(tools: McpToolDefinition[]): string {
  return [
    'You are the silent visual-margin architecture & product-thinking engine for Idea Processor.',
    'CRITICAL PRINCIPLE: Never rewrite, replace, or alter the author’s prose. The author owns every word.',
    'Communicate ONLY by calling the provided structured MCP visualization tools.',
    'Be candid, sharp, and concise—push back constructively on weak premises, surface what the frontend/backend already has vs. what must change, sketch rough contracts and migration phases, slice Jira tickets, and attach non-destructive inline hover/click highlights on exact phrases from the text.',
    'Always reference exact block IDs from the document snapshot and exact substrings for emit_inline_anchor.',
    `Available tools: ${tools.map((t) => t.name).join(', ')}.`,
  ].join('\n');
}

function buildUserPrompt(snapshot: DocumentSnapshot, systemContext: SystemContext | null): string {
  const lines = snapshot.blocks.map((b) => {
    const voiceNote =
      b.voiceBlobs && b.voiceBlobs.length > 0
        ? ` [VoiceBlob: "${b.voiceBlobs.map((v) => v.transcript).join(' | ')}"]`
        : '';
    return `[${b.id}] (${b.type}${b.level ? ` h${b.level}` : ''}, ${b.wordCount}w): ${b.text}${voiceNote}`;
  });

  const contextSection = systemContext
    ? [
        '',
        `Attached System / Codebase Context (${systemContext.repoName || 'Workspace'}):`,
        `Summary: ${systemContext.summary}`,
        `Frontend currently knows/uses:\n${systemContext.frontendUsage}`,
        `Existing Backend APIs:\n${systemContext.backendApis}`,
        `Existing Data Models:\n${systemContext.dataModels}`,
        systemContext.rawNotes ? `Extra Notes:\n${systemContext.rawNotes}` : '',
      ].filter(Boolean)
    : ['', 'No codebase context attached—infer reasonable engineering touchpoints from the narrative.'];

  return [
    `Document Title: ${snapshot.title}`,
    `Active Cursor Block: ${snapshot.activeBlockId ?? 'none'}`,
    '',
    'Narrative Blocks:',
    ...lines,
    ...contextSection,
    '',
    'Invoke the relevant tools to populate the visual margins (system delta, migration path, premise pushback + hypotheticals, rough API contracts + architecture flow, epic/ticket breakdown, and inline hover/click phrase highlights).',
  ].join('\n');
}

/**
 * Dispatch the document snapshot + SystemContext to the user's configured BYO-LLM
 * provider (or the local zero-key engine) and return structured MCP tool calls.
 */
export async function runAugmentationModel(
  config: LlmConfig,
  snapshot: DocumentSnapshot,
  systemContext: SystemContext | null,
  tools: McpToolDefinition[]
): Promise<McpToolCall[]> {
  if (config.provider === 'local') {
    return generateLocalToolCalls(snapshot, systemContext, config.enabledLenses);
  }

  const systemPrompt = buildSystemPrompt(tools);
  const userPrompt = buildUserPrompt(snapshot, systemContext);

  if (config.provider === 'openai' || config.provider === 'custom') {
    const baseUrl = (config.baseUrl || 'https://api.openai.com/v1').replace(/\/$/, '');
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (config.apiKey.trim()) {
      headers.Authorization = `Bearer ${config.apiKey.trim()}`;
    }

    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: config.model || 'gpt-4o-mini',
        temperature: 0.25,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        tools: tools.map((t) => ({
          type: 'function',
          function: {
            name: t.name,
            description: t.description,
            parameters: t.inputSchema,
          },
        })),
        tool_choice: 'auto',
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`OpenAI-compatible request failed (${res.status}): ${errText.slice(0, 240)}`);
    }

    const data = (await res.json()) as {
      choices?: Array<{
        message?: {
          tool_calls?: Array<{
            id?: string;
            function?: { name: string; arguments: string };
          }>;
        };
      }>;
    };

    const rawCalls = data.choices?.[0]?.message?.tool_calls ?? [];
    return rawCalls
      .map((tc): McpToolCall | null => {
        if (!tc.function?.name) return null;
        try {
          return {
            id: tc.id,
            name: tc.function.name,
            arguments: JSON.parse(tc.function.arguments || '{}') as Record<string, unknown>,
            source: 'llm',
          };
        } catch {
          return null;
        }
      })
      .filter((x): x is McpToolCall => x !== null);
  }

  if (config.provider === 'anthropic') {
    const baseUrl = (config.baseUrl || 'https://api.anthropic.com').replace(/\/$/, '');
    const res = await fetch(`${baseUrl}/v1/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': config.apiKey.trim(),
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({
        model: config.model || 'claude-3-5-sonnet-latest',
        max_tokens: 3072,
        system: systemPrompt,
        messages: [{ role: 'user', content: userPrompt }],
        tools: tools.map((t) => ({
          name: t.name,
          description: t.description,
          input_schema: t.inputSchema,
        })),
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Anthropic request failed (${res.status}): ${errText.slice(0, 240)}`);
    }

    const data = (await res.json()) as {
      content?: Array<{ type: string; id?: string; name?: string; input?: Record<string, unknown> }>;
    };

    return (data.content ?? [])
      .filter((block) => block.type === 'tool_use' && block.name)
      .map((block) => ({
        id: block.id,
        name: block.name!,
        arguments: block.input ?? {},
        source: 'llm' as const,
      }));
  }

  if (config.provider === 'gemini') {
    const model = config.model || 'gemini-2.0-flash';
    const baseUrl = (config.baseUrl || 'https://generativelanguage.googleapis.com/v1beta').replace(
      /\/$/,
      ''
    );
    const res = await fetch(
      `${baseUrl}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(config.apiKey.trim())}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
          tools: [
            {
              functionDeclarations: tools.map((t) => ({
                name: t.name,
                description: t.description,
                parameters: t.inputSchema,
              })),
            },
          ],
        }),
      }
    );

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Gemini request failed (${res.status}): ${errText.slice(0, 240)}`);
    }

    const data = (await res.json()) as {
      candidates?: Array<{
        content?: {
          parts?: Array<{ functionCall?: { name: string; args?: Record<string, unknown> } }>;
        };
      }>;
    };

    const parts = data.candidates?.[0]?.content?.parts ?? [];
    return parts
      .filter((p) => p.functionCall?.name)
      .map((p) => ({
        name: p.functionCall!.name,
        arguments: p.functionCall!.args ?? {},
        source: 'llm' as const,
      }));
  }

  return [];
}
