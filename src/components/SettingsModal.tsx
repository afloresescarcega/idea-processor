import React, { useState } from 'react';
import { X } from 'lucide-react';
import type { LensKind, LlmConfig, LlmProviderKind } from '../harness/types';

interface SettingsModalProps {
  config: LlmConfig;
  onSave: (config: LlmConfig) => void;
  onClose: () => void;
}

const PROVIDER_DEFAULTS: Record<LlmProviderKind, { model: string; baseUrl: string; hint: string }> =
  {
    local: {
      model: 'idea-heuristic-v1',
      baseUrl: '',
      hint: 'Runs locally in your browser with zero API keys—uses both your narrative and System Context.',
    },
    openai: {
      model: 'gpt-4o-mini',
      baseUrl: 'https://api.openai.com/v1',
      hint: 'Uses native OpenAI tool_calls directly against the Idea Processor MCP schemas.',
    },
    anthropic: {
      model: 'claude-3-5-sonnet-latest',
      baseUrl: 'https://api.anthropic.com',
      hint: 'Uses native Anthropic tool_use directly from the browser (key stays in localStorage).',
    },
    gemini: {
      model: 'gemini-2.0-flash',
      baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
      hint: 'Uses native Gemini functionDeclarations directly against the Idea Processor harness.',
    },
    custom: {
      model: 'llama3.2',
      baseUrl: 'http://localhost:11434/v1',
      hint: 'Any OpenAI-compatible server: Ollama, LM Studio, OpenRouter, Groq, or local vLLM.',
    },
  };

const LENS_OPTIONS: Array<{ id: LensKind; label: string; desc: string }> = [
  {
    id: 'delta',
    label: 'Current State vs. Delta',
    desc: 'What FE/BE already has vs. what needs to be added or changed',
  },
  {
    id: 'pushback',
    label: 'Premise Pushback & Hypotheticals',
    desc: 'Candid challenges, "what breaks if we do this?" simulations, and sharp questions',
  },
  {
    id: 'migration',
    label: 'Migration Path',
    desc: 'Phased zero-downtime rollout steps with rollback safety badges',
  },
  {
    id: 'architecture',
    label: 'Rough API Contracts & Architecture',
    desc: 'HTTP/event/FE-state shapes plus a lightweight data-flow diagram',
  },
  {
    id: 'tickets',
    label: 'Epic & Ticket Breakdown',
    desc: 'Sequenced Jira-style slices with FE/BE/Infra/UX ownership and dependency flow',
  },
  {
    id: 'anchors',
    label: 'Inline Hover/Click Highlights',
    desc: 'Non-destructive ProseMirror highlights revealing details right on top of phrases',
  },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({ config, onSave, onClose }) => {
  const [draft, setDraft] = useState<LlmConfig>(config);

  const handleProviderChange = (provider: LlmProviderKind) => {
    const def = PROVIDER_DEFAULTS[provider];
    setDraft((prev) => ({
      ...prev,
      provider,
      model: def.model,
      baseUrl: def.baseUrl,
    }));
  };

  const toggleLens = (lens: LensKind) => {
    setDraft((prev) => {
      const exists = prev.enabledLenses.includes(lens);
      return {
        ...prev,
        enabledLenses: exists
          ? prev.enabledLenses.filter((l) => l !== lens)
          : [...prev.enabledLenses, lens],
      };
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(draft);
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="BYO-LLM Settings"
      >
        <div className="modal-head">
          <div>
            <h3>Bring Your Own LLM</h3>
            <p>
              Every provider receives your narrative + System Context and responds strictly via MCP
              tool calls.
            </p>
          </div>
          <button type="button" className="icon-dismiss" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="modal-body">
          <label className="field-label">
            <span>Model Provider</span>
            <div className="provider-grid">
              {(['local', 'openai', 'anthropic', 'gemini', 'custom'] as LlmProviderKind[]).map(
                (p) => (
                  <button
                    key={p}
                    type="button"
                    className={`provider-pill ${draft.provider === p ? 'is-selected' : ''}`}
                    onClick={() => handleProviderChange(p)}
                  >
                    {p === 'local'
                      ? 'Local (Zero-Key)'
                      : p === 'openai'
                        ? 'OpenAI'
                        : p === 'anthropic'
                          ? 'Anthropic'
                          : p === 'gemini'
                            ? 'Gemini'
                            : 'Ollama / Custom'}
                  </button>
                )
              )}
            </div>
            <small className="field-hint">{PROVIDER_DEFAULTS[draft.provider].hint}</small>
          </label>

          {draft.provider !== 'local' && (
            <>
              <div className="field-row">
                <label className="field-label">
                  <span>Model</span>
                  <input
                    type="text"
                    className="text-input"
                    value={draft.model}
                    onChange={(e) => setDraft({ ...draft, model: e.target.value })}
                    placeholder={PROVIDER_DEFAULTS[draft.provider].model}
                  />
                </label>

                <label className="field-label">
                  <span>API Key {draft.provider === 'custom' ? '(optional)' : ''}</span>
                  <input
                    type="password"
                    className="text-input"
                    value={draft.apiKey}
                    onChange={(e) => setDraft({ ...draft, apiKey: e.target.value })}
                    placeholder="Stored locally in browser only"
                  />
                </label>
              </div>

              <label className="field-label">
                <span>Base URL</span>
                <input
                  type="text"
                  className="text-input"
                  value={draft.baseUrl}
                  onChange={(e) => setDraft({ ...draft, baseUrl: e.target.value })}
                  placeholder={PROVIDER_DEFAULTS[draft.provider].baseUrl}
                />
              </label>
            </>
          )}

          <div className="field-label">
            <span>Active Lenses</span>
            <div className="lens-toggle-list">
              {LENS_OPTIONS.map((opt) => {
                const checked = draft.enabledLenses.includes(opt.id);
                return (
                  <label key={opt.id} className={`lens-toggle-row ${checked ? 'is-checked' : ''}`}>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleLens(opt.id)}
                    />
                    <div>
                      <strong>{opt.label}</strong>
                      <span>{opt.desc}</span>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="modal-foot">
            <button type="button" className="mini-btn" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="mini-btn primary-mini-btn">
              Save & Refresh Lenses
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
