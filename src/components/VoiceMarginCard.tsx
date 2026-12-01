import React, { useEffect, useState } from 'react';
import { Check, Mic, Play, Square, Trash2, Wand2 } from 'lucide-react';
import type { VoiceBlobRef } from '../harness/types';
import { getVoiceAudioUrl } from '../editor/voiceCapture';

interface VoiceMarginCardProps {
  blobs: Array<VoiceBlobRef & { blockId: string }>;
  selectedBlobId: string | null;
  onSelectBlob: (id: string) => void;
  onUpdateTranscript: (id: string, transcript: string) => void;
  onWeaveIntoText: (id: string, text: string) => void;
  onDeleteBlob: (id: string) => void;
  onJumpToBlock: (blockId: string) => void;
  onStopRecording?: () => void;
}

export const VoiceMarginCard: React.FC<VoiceMarginCardProps> = ({
  blobs,
  selectedBlobId,
  onSelectBlob,
  onUpdateTranscript,
  onWeaveIntoText,
  onDeleteBlob,
  onJumpToBlock,
  onStopRecording,
}) => {
  const activeBlob = blobs.find((b) => b.id === selectedBlobId) ?? blobs[0] ?? null;
  const [draft, setDraft] = useState(activeBlob?.transcript ?? '');
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    setDraft(activeBlob?.transcript ?? '');
  }, [activeBlob?.id, activeBlob?.transcript]);

  if (blobs.length === 0) {
    return (
      <div className="empty-lens-card">
        <Mic size={16} />
        <p>
          Click <strong>Voice Blob</strong> in the toolbar to drop a raw spoken thought at your
          cursor. Background lenses read its transcript too, while your prose stays untouched until
          you choose to weave it in.
        </p>
      </div>
    );
  }

  if (!activeBlob) return null;

  const audioUrl = getVoiceAudioUrl(activeBlob.id);

  const handlePlay = () => {
    if (!audioUrl) return;
    const audio = new Audio(audioUrl);
    setPlaying(true);
    audio.onended = () => setPlaying(false);
    audio.onerror = () => setPlaying(false);
    void audio.play();
  };

  return (
    <section className="margin-card voice-margin-card">
      <div className="margin-card-head">
        <div className="voice-card-title">
          <span
            className={`voice-mini-orb ${activeBlob.status === 'recording' ? 'is-recording' : ''}`}
          />
          <span>Voice Blob Transcript</span>
        </div>
        <span className="card-chip">
          {activeBlob.status === 'recording' ? 'Listening…' : `${activeBlob.durationSec}s raw`}
        </span>
      </div>

      {blobs.length > 1 && (
        <div className="voice-blob-switcher">
          {blobs.map((b, idx) => (
            <button
              key={b.id}
              type="button"
              className={`voice-switch-pill ${b.id === activeBlob.id ? 'is-active' : ''}`}
              onClick={() => {
                onSelectBlob(b.id);
                onJumpToBlock(b.blockId);
              }}
            >
              Blob #{idx + 1}
            </button>
          ))}
        </div>
      )}

      <p className="voice-faithfulness-note">
        Kept faithfully separate from your prose. Margin lenses incorporate this spoken note
        automatically—weave into your doc only when ready.
      </p>

      <textarea
        className="voice-transcript-box"
        rows={4}
        value={draft}
        placeholder={
          activeBlob.status === 'recording'
            ? 'Speaking now… live words appear here as you talk.'
            : 'Type or refine the spoken note here…'
        }
        onChange={(e) => {
          setDraft(e.target.value);
          onUpdateTranscript(activeBlob.id, e.target.value);
        }}
      />

      <div className="voice-card-actions">
        {activeBlob.status === 'recording' && onStopRecording ? (
          <button type="button" className="mini-btn danger-btn" onClick={onStopRecording}>
            <Square size={12} /> Stop
          </button>
        ) : (
          <>
            {audioUrl && (
              <button type="button" className="mini-btn" onClick={handlePlay} disabled={playing}>
                <Play size={12} /> {playing ? 'Playing…' : 'Play'}
              </button>
            )}
            <button
              type="button"
              className="mini-btn primary-mini-btn"
              disabled={!draft.trim()}
              onClick={() => onWeaveIntoText(activeBlob.id, draft.trim())}
              title="Replace the inline voice blob with this refined text"
            >
              <Wand2 size={12} /> Weave into text
            </button>
            <button
              type="button"
              className="mini-btn"
              onClick={() => onJumpToBlock(activeBlob.blockId)}
              title="Scroll to blob in document"
            >
              <Check size={12} /> Locate
            </button>
            <button
              type="button"
              className="mini-btn ghost-danger"
              onClick={() => onDeleteBlob(activeBlob.id)}
              title="Remove voice blob"
            >
              <Trash2 size={12} />
            </button>
          </>
        )}
      </div>
    </section>
  );
};
