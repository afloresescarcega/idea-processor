import React, { useState } from 'react';
import { Database, RotateCcw, Trash2, X } from 'lucide-react';
import type { SystemContext } from '../harness/types';
import { SAMPLE_SYSTEM_CONTEXT } from '../data/sampleDocument';

interface SystemContextDrawerProps {
  context: SystemContext | null;
  onSave: (next: SystemContext | null) => void;
  onClose: () => void;
}

const EMPTY_CONTEXT: SystemContext = {
  repoName: '',
  summary: '',
  frontendUsage: '',
  backendApis: '',
  dataModels: '',
  rawNotes: '',
  updatedAt: Date.now(),
};

export const SystemContextDrawer: React.FC<SystemContextDrawerProps> = ({
  context,
  onSave,
  onClose,
}) => {
  const [draft, setDraft] = useState<SystemContext>(context ?? EMPTY_CONTEXT);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const isBlank =
      !draft.repoName.trim() &&
      !draft.summary.trim() &&
      !draft.frontendUsage.trim() &&
      !draft.backendApis.trim() &&
      !draft.dataModels.trim() &&
      !(draft.rawNotes ?? '').trim();

    onSave(isBlank ? null : { ...draft, updatedAt: Date.now() });
    onClose();
  };

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <aside
        className="context-drawer"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Codebase and System Context"
      >
        <div className="drawer-head">
          <div className="inspector-head-title">
            <Database size={16} />
            <div>
              <h3>Codebase & System Context</h3>
              <p>
                Passed alongside your narrative to both the local analyzer and BYO-LLM so margin
                lenses know what already exists before proposing deltas.
              </p>
            </div>
          </div>
          <button type="button" className="icon-dismiss" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="drawer-body">
          <div className="drawer-preset-bar">
            <button
              type="button"
              className="mini-btn"
              onClick={() => setDraft({ ...SAMPLE_SYSTEM_CONTEXT, updatedAt: Date.now() })}
            >
              <RotateCcw size={12} /> Load Starter Context
            </button>
            <button
              type="button"
              className="mini-btn ghost-danger"
              onClick={() => setDraft({ ...EMPTY_CONTEXT, updatedAt: Date.now() })}
            >
              <Trash2 size={12} /> Clear
            </button>
          </div>

          <label className="field-label">
            <span>Repo / Service Name</span>
            <input
              type="text"
              className="text-input"
              value={draft.repoName}
              onChange={(e) => setDraft({ ...draft, repoName: e.target.value })}
              placeholder="e.g. acme-workspace-web + core-api"
            />
          </label>

          <label className="field-label">
            <span>Architecture Summary</span>
            <textarea
              className="drawer-textarea"
              rows={2}
              value={draft.summary}
              onChange={(e) => setDraft({ ...draft, summary: e.target.value })}
              placeholder="Stack, tenancy model, key constraints…"
            />
          </label>

          <label className="field-label">
            <span>Frontend State, Hooks & Components (one per line)</span>
            <textarea
              className="drawer-textarea mono-area"
              rows={5}
              value={draft.frontendUsage}
              onChange={(e) => setDraft({ ...draft, frontendUsage: e.target.value })}
              placeholder="useWorkspaceAuth() — returns { role, workspaceId }"
            />
          </label>

          <label className="field-label">
            <span>Existing Backend APIs & Events (one per line)</span>
            <textarea
              className="drawer-textarea mono-area"
              rows={4}
              value={draft.backendApis}
              onChange={(e) => setDraft({ ...draft, backendApis: e.target.value })}
              placeholder="GET /api/v1/workspaces/:id/bootstrap — returns projects[]"
            />
          </label>

          <label className="field-label">
            <span>Data Models / Tables (one per line)</span>
            <textarea
              className="drawer-textarea mono-area"
              rows={4}
              value={draft.dataModels}
              onChange={(e) => setDraft({ ...draft, dataModels: e.target.value })}
              placeholder="projects (id, workspace_id, name, archived_at)"
            />
          </label>

          <label className="field-label">
            <span>Extra Repo Notes / Feature Flags / Manifest (optional)</span>
            <textarea
              className="drawer-textarea"
              rows={2}
              value={draft.rawNotes ?? ''}
              onChange={(e) => setDraft({ ...draft, rawNotes: e.target.value })}
              placeholder="Middleware paths, LaunchDarkly flag conventions, SLAs…"
            />
          </label>

          <div className="drawer-foot">
            <button type="button" className="mini-btn" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="mini-btn primary-mini-btn">
              Save & Refresh Lenses
            </button>
          </div>
        </form>
      </aside>
    </div>
  );
};
