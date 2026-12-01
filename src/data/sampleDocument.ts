import type { SystemContext } from '../harness/types';

export const SAMPLE_TITLE = 'Project-Level Permissions & External Guest Invites';

export const SAMPLE_SYSTEM_CONTEXT: SystemContext = {
  repoName: 'acme-workspace-web + core-api',
  summary:
    'Multi-tenant B2B project workspace app (React + Zustand frontend, Node/Postgres REST API). Currently permissions are flat at the workspace level.',
  frontendUsage: [
    'useWorkspaceAuth() — returns { role: "owner" | "member", canInvite, workspaceId }',
    'WorkspaceStore (Zustand) — hydrates workspace.projects[] directly from GET /api/v1/workspaces/:id/bootstrap',
    'SidebarProjectList.tsx — renders all workspace.projects[] without visibility badges or per-project roles',
    'InviteMemberModal.tsx — workspace-wide email invite; only supports owner/member role',
    'ProjectHeader.tsx — displays project title and archive button; no visibility toggle or member drawer',
  ].join('\n'),
  backendApis: [
    'GET /api/v1/workspaces/:id/bootstrap — returns workspace metadata, current member role, and all non-archived projects',
    'POST /api/v1/workspaces/:id/invites — creates workspace invite token and sends email',
    'GET /api/v1/projects/:projectId — verifies workspace_members membership only (no per-project ACL check)',
  ].join('\n'),
  dataModels: [
    'workspace_members (id, workspace_id, user_id, role: "owner" | "member", created_at)',
    'projects (id, workspace_id, name, slug, archived_at, created_at)',
    'audit_events (id, workspace_id, actor_id, event_type, metadata_json, created_at)',
  ].join('\n'),
  rawNotes:
    'AuthZ middleware lives in api/middleware/requireWorkspaceMember.ts. Feature flags use LaunchDarkly (flag prefix: acl_*).',
  updatedAt: Date.now(),
};

/**
 * Natural, conversational PM/engineer feature narrative ("word vomit" friendly)
 * with an embedded Voice Blob and realistic premise trade-offs so opening
 * Idea Processor immediately showcases all 6 MCP lenses live.
 */
export const SAMPLE_DOC_JSON = {
  type: 'doc',
  content: [
    {
      type: 'heading',
      attrs: { level: 1, blockId: 'b_1' },
      content: [{ type: 'text', text: 'Project-Level Permissions & External Guest Invites' }],
    },
    {
      type: 'paragraph',
      attrs: { blockId: 'b_2' },
      content: [
        {
          type: 'text',
          text: 'Okay, here is the rough story before we sink two sprints into building anything. Enterprise prospects keep stalling in trials because the moment they invite an outside agency contractor or client stakeholder, that person lands in the sidebar and immediately sees every internal project in the workspace.',
        },
      ],
    },
    {
      type: 'paragraph',
      attrs: { blockId: 'b_3' },
      content: [
        {
          type: 'text',
          text: 'From the user side, what we actually want feels simple: let a project lead invite an external guest to a single project as a viewer or commenter, and give workspace admins a visibility toggle to switch a project from Workspace Open to Invite Only.',
        },
      ],
    },
    {
      type: 'heading',
      attrs: { level: 2, blockId: 'b_4' },
      content: [{ type: 'text', text: 'Rough shortcut & rollout thoughts' }],
    },
    {
      type: 'paragraph',
      attrs: { blockId: 'b_5' },
      content: [
        {
          type: 'text',
          text: 'My gut says we keep v1 super lightweight—maybe we just add a guest_project_ids array on workspace_members and filter the sidebar project list on the frontend so we avoid rewriting every backend query right away. ',
        },
        {
          type: 'voiceBlob',
          attrs: {
            id: 'vb_guest_edge_1',
            transcript:
              'Wait—also what happens if an external guest gets promoted to a full workspace member later, or if a teammate drops a deep link to an Invite Only project in Slack? Do we show a 404 or a Request Access gate? Let us not overbuild an approval queue in v1, maybe just a clean locked screen naming the project owner.',
            durationSec: 16,
            status: 'raw',
            createdAt: Date.now() - 95000,
          },
        },
        {
          type: 'text',
          text: ' That way InviteMemberModal only needs a project picker dropdown and a guest role chip.',
        },
      ],
    },
    {
      type: 'paragraph',
      attrs: { blockId: 'b_6' },
      content: [
        {
          type: 'text',
          text: 'For launch, I was thinking we flip existing workspaces over on Monday so all new projects default to Invite Only, and auto-downgrade guests to read-only after 30 days of inactivity so external seats do not linger forever.',
        },
      ],
    },
    {
      type: 'heading',
      attrs: { level: 2, blockId: 'b_7' },
      content: [{ type: 'text', text: 'UX polish & enterprise requirements' }],
    },
    {
      type: 'paragraph',
      attrs: { blockId: 'b_8' },
      content: [
        {
          type: 'text',
          text: 'Deep-linked project URLs and ProjectHeader should feel calm—guests should never hit a broken redirect loop on a shared link, and security teams need a clear audit trail recording who invited each external guest and when project visibility changed.',
        },
      ],
    },
  ],
};
