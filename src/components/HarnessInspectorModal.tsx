import React, { useState } from 'react';
import { Play, Terminal, X } from 'lucide-react';
import type { DocumentSnapshot, HarnessState, McpToolCall } from '../harness/types';

interface HarnessInspectorModalProps {
  harnessState: HarnessState;
  snapshot: DocumentSnapshot;
  onDispatchToolCall: (call: McpToolCall) => void;
  onClose: () => void;
}

export const HarnessInspectorModal: React.FC<HarnessInspectorModalProps> = ({
  harnessState,
  snapshot,
  onDispatchToolCall,
  onClose,
}) => {
  const firstBody = snapshot.blocks.find((b) => b.type !== 'heading') ?? snapshot.blocks[0];
  const firstId = firstBody?.id ?? 'b_2';
  const lastId = snapshot.blocks[snapshot.blocks.length - 1]?.id ?? firstId;
  const samplePhrase = firstBody?.text.split(/\s+/).slice(0, 3).join(' ') || 'external guest';

  const presets: Array<{ label: string; payload: McpToolCall }> = [
    {
      label: 'Premise Pushback',
      payload: {
        name: 'emit_pushback',
        source: 'mcp-external',
        arguments: {
          blockId: lastId,
          severity: 'risk',
          category: 'Billing Edge Case',
          title: 'Clarify guest-to-member seat billing transition',
          challenge:
            'If an external guest is promoted to full member mid-cycle, confirm whether Stripe triggers an immediate prorated invoice or waits for renewal.',
          hypothetical: {
            premise: 'A guest upgrades mid-month without seat check',
            breaksOrChanges: [
              'Org exceeds contracted seat cap silently',
              'Admin gets surprised by mid-cycle invoice',
            ],
          },
          questions: ['Should promotion require Workspace Owner confirmation?'],
        },
      },
    },
    {
      label: 'Inline Highlight',
      payload: {
        name: 'emit_inline_anchor',
        source: 'mcp-external',
        arguments: {
          blockId: firstId,
          phrase: samplePhrase,
          kind: 'existing-fe',
          label: 'MCP Inline Note',
          title: 'Attached live via MCP Playground',
          details: [
            'Rendered purely through ProseMirror Decoration.inline.',
            'Author prose and undo history remain completely untouched.',
          ],
          codeChips: ['Decoration.inline', firstId],
          targetLens: 'delta',
        },
      },
    },
    {
      label: 'Migration Step',
      payload: {
        name: 'emit_migration_plan',
        source: 'mcp-external',
        arguments: {
          title: 'Canary Rollout Plan',
          strategy: 'Internal dogfood → 10% enterprise beta → GA',
          steps: [
            {
              phase: 1,
              label: 'Additive schema & dual-read',
              kind: 'schema',
              owner: 'BE',
              detail: 'Ship project_memberships with zero breaking queries.',
              rollbackSafe: true,
              blockId: firstId,
            },
            {
              phase: 2,
              label: 'Beta cohort cutover',
              kind: 'cutover',
              owner: 'FE',
              detail: 'Enable acl_project_v1 for 5 design-partner workspaces.',
              rollbackSafe: true,
              blockId: lastId,
            },
          ],
        },
      },
    },
  ];

  const [jsonInput, setJsonInput] = useState(() => JSON.stringify(presets[0].payload, null, 2));
  const [feedback, setFeedback] = useState<string | null>(null);
  const [tab, setTab] = useState<'playground' | 'schemas' | 'log'>('playground');

  const handleRun = () => {
    try {
      const parsed = JSON.parse(jsonInput) as McpToolCall;
      if (!parsed.name || !parsed.arguments) {
        setFeedback('Payload must contain "name" and "arguments".');
        return;
      }
      onDispatchToolCall({ ...parsed, source: 'mcp-external' });
      setFeedback(`Dispatched ${parsed.name} into the Idea Processor harness.`);
    } catch (err) {
      setFeedback(`Invalid JSON: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card modal-wide"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="MCP Harness Inspector"
      >
        <div className="modal-head">
          <div className="inspector-head-title">
            <Terminal size={16} />
            <div>
              <h3>MCP-Like Editor Harness</h3>
              <p>
                Protocol: <code>listTools()</code>, <code>callTool()</code>, and{' '}
                <code>window.__IDEA_HARNESS__.handleJsonRpc(...)</code> (reads{' '}
                <code>document://current</code> &amp; <code>context://system</code>).
              </p>
            </div>
          </div>
          <button type="button" className="icon-dismiss" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        <div className="inspector-tabs">
          <button
            type="button"
            className={tab === 'playground' ? 'is-active' : ''}
            onClick={() => setTab('playground')}
          >
            Tool-Call Playground
          </button>
          <button
            type="button"
            className={tab === 'schemas' ? 'is-active' : ''}
            onClick={() => setTab('schemas')}
          >
            Registered Tools ({harnessState.registeredTools.length})
          </button>
          <button
            type="button"
            className={tab === 'log' ? 'is-active' : ''}
            onClick={() => setTab('log')}
          >
            Live Call Log ({harnessState.toolLog.length})
          </button>
        </div>

        <div className="modal-body inspector-body">
          {tab === 'playground' && (
            <>
              <div className="preset-row">
                {presets.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    className="preset-pill"
                    onClick={() => {
                      setJsonInput(JSON.stringify(p.payload, null, 2));
                      setFeedback(null);
                    }}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <textarea
                className="code-textarea"
                rows={13}
                value={jsonInput}
                onChange={(e) => setJsonInput(e.target.value)}
                spellCheck={false}
              />
              <div className="playground-actions">
                <span className="playground-feedback">
                  {feedback ??
                    `Block IDs: ${snapshot.blocks.map((b) => b.id).slice(0, 8).join(', ')}`}
                </span>
                <button type="button" className="mini-btn primary-mini-btn" onClick={handleRun}>
                  <Play size={12} /> Execute Tool Call
                </button>
              </div>
            </>
          )}

          {tab === 'schemas' && (
            <div className="schema-list">
              {harnessState.registeredTools.map((tool) => (
                <div key={tool.name} className="schema-card">
                  <div className="schema-head">
                    <code>{tool.name}</code>
                    <span className="surface-tag">{tool.surface}</span>
                  </div>
                  <p>{tool.description}</p>
                  <pre>{JSON.stringify(tool.inputSchema, null, 2)}</pre>
                </div>
              ))}
            </div>
          )}

          {tab === 'log' && (
            <div className="log-list">
              {harnessState.toolLog.length === 0 ? (
                <p className="muted-empty">No tool calls recorded yet.</p>
              ) : (
                harnessState.toolLog.map((entry) => (
                  <div
                    key={entry.id}
                    className={`log-item ${entry.result.ok ? 'is-ok' : 'is-err'}`}
                  >
                    <div className="log-top">
                      <code>{entry.call.name}</code>
                      <span className="log-source">{entry.call.source ?? 'local'}</span>
                      <span className="log-time">
                        {new Date(entry.timestamp).toLocaleTimeString()}
                      </span>
                    </div>
                    <p>{entry.result.message}</p>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
