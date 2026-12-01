import React from 'react';
import { NodeViewWrapper } from '@tiptap/react';
import type { NodeViewProps } from '@tiptap/react';
import type { VoiceBlobAttrs } from './VoiceBlobExtension';

function formatDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem.toString().padStart(2, '0')}`;
}

export const VoiceBlobNodeView: React.FC<NodeViewProps> = ({ node, extension, selected }) => {
  const attrs = node.attrs as VoiceBlobAttrs;
  const isRecording = attrs.status === 'recording';
  const isRefined = attrs.status === 'refined';
  const wordCount = attrs.transcript.trim() ? attrs.transcript.trim().split(/\s+/).length : 0;

  const handleClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const onSelect = extension.options.onSelectBlob as ((id: string) => void) | undefined;
    onSelect?.(attrs.id);
  };

  return (
    <NodeViewWrapper as="span" className="voice-blob-wrapper">
      <button
        type="button"
        onClick={handleClick}
        data-voice-blob-id={attrs.id}
        title={
          isRecording
            ? 'Listening… click to view side transcript'
            : attrs.transcript
              ? `Voice blob (${wordCount}w) — click to inspect or weave in margin`
              : 'Empty voice blob — click to add or edit transcript in margin'
        }
        className={[
          'voice-blob-pill',
          isRecording ? 'is-recording' : '',
          isRefined ? 'is-refined' : '',
          selected ? 'is-selected' : '',
        ]
          .filter(Boolean)
          .join(' ')}
      >
        <span className="voice-blob-orb" aria-hidden="true">
          <span className="voice-blob-orb-core" />
        </span>
        <span className="voice-blob-waves" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
        <span className="voice-blob-meta">
          {isRecording
            ? 'listening'
            : attrs.durationSec > 0
              ? formatDuration(attrs.durationSec)
              : `${wordCount || 'voice'}${wordCount ? 'w' : ''}`}
        </span>
      </button>
    </NodeViewWrapper>
  );
};
