import React from 'react';
import type { Editor } from '@tiptap/react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Database,
  Eye,
  EyeOff,
  Highlighter,
  Italic,
  List,
  ListOrdered,
  Mic,
  Quote,
  Redo2,
  Settings2,
  Sparkles,
  Square,
  Terminal,
  Underline,
  Undo2,
} from 'lucide-react';
import type { LlmProviderKind } from '../harness/types';

interface ToolbarProps {
  editor: Editor | null;
  title: string;
  onTitleChange: (title: string) => void;
  wordCount: number;
  isRecordingVoice: boolean;
  onToggleVoiceBlob: () => void;
  isAnalyzing: boolean;
  onAnalyzeNow: () => void;
  inlineHintsEnabled: boolean;
  onToggleInlineHints: () => void;
  inlineAnchorCount: number;
  hasSystemContext: boolean;
  systemContextLabel: string;
  onOpenSystemContext: () => void;
  provider: LlmProviderKind;
  onOpenSettings: () => void;
  onOpenInspector: () => void;
  toolCallCount: number;
}

const FONT_OPTIONS = [
  { label: 'Newsreader', value: '"Newsreader", Georgia, serif' },
  { label: 'Inter', value: '"Inter", system-ui, sans-serif' },
  { label: 'Editorial Serif', value: '"Instrument Serif", Georgia, serif' },
  { label: 'JetBrains Mono', value: '"JetBrains Mono", monospace' },
];

export const Toolbar: React.FC<ToolbarProps> = ({
  editor,
  title,
  onTitleChange,
  wordCount,
  isRecordingVoice,
  onToggleVoiceBlob,
  isAnalyzing,
  onAnalyzeNow,
  inlineHintsEnabled,
  onToggleInlineHints,
  inlineAnchorCount,
  hasSystemContext,
  systemContextLabel,
  onOpenSystemContext,
  provider,
  onOpenSettings,
  onOpenInspector,
  toolCallCount,
}) => {
  const currentHeading = editor?.isActive('heading', { level: 1 })
    ? 'h1'
    : editor?.isActive('heading', { level: 2 })
      ? 'h2'
      : editor?.isActive('heading', { level: 3 })
        ? 'h3'
        : 'p';

  const handleHeadingChange = (value: string) => {
    if (!editor) return;
    if (value === 'p') editor.chain().focus().setParagraph().run();
    if (value === 'h1') editor.chain().focus().toggleHeading({ level: 1 }).run();
    if (value === 'h2') editor.chain().focus().toggleHeading({ level: 2 }).run();
    if (value === 'h3') editor.chain().focus().toggleHeading({ level: 3 }).run();
  };

  const handleFontChange = (value: string) => {
    if (!editor) return;
    editor.chain().focus().setFontFamily(value).run();
  };

  const providerBadge =
    provider === 'local'
      ? 'Local Engine'
      : provider === 'openai'
        ? 'OpenAI'
        : provider === 'anthropic'
          ? 'Anthropic'
          : provider === 'gemini'
            ? 'Gemini'
            : 'Custom LLM';

  return (
    <header className="top-chrome">
      <div className="top-bar-row">
        <div className="doc-identity">
          <div className="brand-mark" aria-hidden="true" title="Idea Processor">
            <span className="brand-page" />
            <span className="brand-margin-dot" />
            <span className="brand-margin-dot-alt" />
          </div>
          <input
            type="text"
            className="doc-title-input"
            value={title}
            onChange={(e) => onTitleChange(e.target.value)}
            aria-label="Document title"
            placeholder="Untitled feature narrative"
          />
          <span className="word-count-pill">{wordCount} words</span>
        </div>

        <div className="top-actions">
          <button
            type="button"
            onClick={onToggleVoiceBlob}
            className={`action-btn voice-action-btn ${isRecordingVoice ? 'is-recording' : ''}`}
            title="Speak a raw thought into an inline Voice Blob at your cursor"
          >
            {isRecordingVoice ? <Square size={14} /> : <Mic size={14} />}
            <span>{isRecordingVoice ? 'Stop Voice' : 'Voice Blob'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenSystemContext}
            className={`action-btn ${hasSystemContext ? 'is-grounded' : ''}`}
            title="Attach or edit codebase / frontend / API context for grounded margin lenses"
          >
            <Database size={14} />
            <span>{systemContextLabel}</span>
          </button>

          <button
            type="button"
            onClick={onToggleInlineHints}
            className={`action-btn ${inlineHintsEnabled ? 'is-active' : ''}`}
            title="Toggle non-destructive inline hover/click highlights in your prose"
          >
            {inlineHintsEnabled ? <Eye size={14} /> : <EyeOff size={14} />}
            <span>Highlights</span>
            {inlineAnchorCount > 0 && <span className="tiny-counter">{inlineAnchorCount}</span>}
          </button>

          <button
            type="button"
            onClick={onAnalyzeNow}
            disabled={isAnalyzing}
            className="action-btn primary-action-btn"
            title="Run all active Idea Processor lenses via the MCP tool-call harness"
          >
            <Sparkles size={14} className={isAnalyzing ? 'spin-soft' : ''} />
            <span>{isAnalyzing ? 'Analyzing…' : 'Refresh Lenses'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            className="action-btn"
            title="Configure BYO-LLM provider and active lenses"
          >
            <Settings2 size={14} />
            <span>{providerBadge}</span>
          </button>

          <button
            type="button"
            onClick={onOpenInspector}
            className="action-btn"
            title="Inspect MCP tool schemas and live tool-call harness"
          >
            <Terminal size={14} />
            <span>MCP</span>
            {toolCallCount > 0 && <span className="tiny-counter">{toolCallCount}</span>}
          </button>
        </div>
      </div>

      <div className="format-bar" role="toolbar" aria-label="Text formatting">
        <div className="format-group">
          <button
            type="button"
            className="fmt-btn"
            onClick={() => editor?.chain().focus().undo().run()}
            disabled={!editor?.can().undo()}
            title="Undo"
          >
            <Undo2 size={15} />
          </button>
          <button
            type="button"
            className="fmt-btn"
            onClick={() => editor?.chain().focus().redo().run()}
            disabled={!editor?.can().redo()}
            title="Redo"
          >
            <Redo2 size={15} />
          </button>
        </div>

        <span className="fmt-divider" />

        <div className="format-group">
          <select
            className="fmt-select"
            value={currentHeading}
            onChange={(e) => handleHeadingChange(e.target.value)}
            aria-label="Text style"
          >
            <option value="p">Normal text</option>
            <option value="h1">Heading 1</option>
            <option value="h2">Heading 2</option>
            <option value="h3">Heading 3</option>
          </select>

          <select
            className="fmt-select"
            defaultValue={FONT_OPTIONS[0].value}
            onChange={(e) => handleFontChange(e.target.value)}
            aria-label="Font family"
          >
            {FONT_OPTIONS.map((f) => (
              <option key={f.label} value={f.value}>
                {f.label}
              </option>
            ))}
          </select>
        </div>

        <span className="fmt-divider" />

        <div className="format-group">
          <button
            type="button"
            className={`fmt-btn ${editor?.isActive('bold') ? 'is-on' : ''}`}
            onClick={() => editor?.chain().focus().toggleBold().run()}
            title="Bold"
          >
            <Bold size={15} />
          </button>
          <button
            type="button"
            className={`fmt-btn ${editor?.isActive('italic') ? 'is-on' : ''}`}
            onClick={() => editor?.chain().focus().toggleItalic().run()}
            title="Italic"
          >
            <Italic size={15} />
          </button>
          <button
            type="button"
            className={`fmt-btn ${editor?.isActive('underline') ? 'is-on' : ''}`}
            onClick={() => editor?.chain().focus().toggleUnderline().run()}
            title="Underline"
          >
            <Underline size={15} />
          </button>
          <button
            type="button"
            className={`fmt-btn ${editor?.isActive('highlight') ? 'is-on' : ''}`}
            onClick={() => editor?.chain().focus().toggleHighlight({ color: '#fef08a' }).run()}
            title="Author highlight"
          >
            <Highlighter size={15} />
          </button>
        </div>

        <span className="fmt-divider" />

        <div className="format-group">
          <button
            type="button"
            className={`fmt-btn ${editor?.isActive({ textAlign: 'left' }) ? 'is-on' : ''}`}
            onClick={() => editor?.chain().focus().setTextAlign('left').run()}
            title="Align left"
          >
            <AlignLeft size={15} />
          </button>
          <button
            type="button"
            className={`fmt-btn ${editor?.isActive({ textAlign: 'center' }) ? 'is-on' : ''}`}
            onClick={() => editor?.chain().focus().setTextAlign('center').run()}
            title="Align center"
          >
            <AlignCenter size={15} />
          </button>
          <button
            type="button"
            className={`fmt-btn ${editor?.isActive({ textAlign: 'right' }) ? 'is-on' : ''}`}
            onClick={() => editor?.chain().focus().setTextAlign('right').run()}
            title="Align right"
          >
            <AlignRight size={15} />
          </button>
        </div>

        <span className="fmt-divider" />

        <div className="format-group">
          <button
            type="button"
            className={`fmt-btn ${editor?.isActive('bulletList') ? 'is-on' : ''}`}
            onClick={() => editor?.chain().focus().toggleBulletList().run()}
            title="Bulleted list"
          >
            <List size={15} />
          </button>
          <button
            type="button"
            className={`fmt-btn ${editor?.isActive('orderedList') ? 'is-on' : ''}`}
            onClick={() => editor?.chain().focus().toggleOrderedList().run()}
            title="Numbered list"
          >
            <ListOrdered size={15} />
          </button>
          <button
            type="button"
            className={`fmt-btn ${editor?.isActive('blockquote') ? 'is-on' : ''}`}
            onClick={() => editor?.chain().focus().toggleBlockquote().run()}
            title="Block quote"
          >
            <Quote size={15} />
          </button>
        </div>
      </div>
    </header>
  );
};
