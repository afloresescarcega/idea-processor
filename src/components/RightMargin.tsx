import React from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  Compass,
  GitBranch,
  Layers,
  ListChecks,
  Mic,
  Network,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  ArchitectureContractAugmentation,
  DocumentSnapshot,
  InlineAnchorAugmentation,
  MigrationPlanAugmentation,
  PushbackAugmentation,
  SystemDeltaAugmentation,
  VoiceBlobRef,
  WorkBreakdownAugmentation,
} from '../harness/types';
import { VoiceMarginCard } from './VoiceMarginCard';
import { ArchitectureFlowSvg } from './ArchitectureFlowSvg';
import { TicketDependencySvg } from './TicketDependencySvg';

export type MarginTab =
  | 'all'
  | 'delta'
  | 'pushback'
  | 'migration'
  | 'architecture'
  | 'tickets'
  | 'voice';

interface RightMarginProps {
  activeTab: MarginTab;
  onChangeTab: (tab: MarginTab) => void;
  snapshot: DocumentSnapshot;
  delta: SystemDeltaAugmentation | null;
  migration: MigrationPlanAugmentation | null;
  pushbacks: PushbackAugmentation[];
  architecture: ArchitectureContractAugmentation | null;
  workBreakdown: WorkBreakdownAugmentation | null;
  inlineAnchors: InlineAnchorAugmentation[];
  voiceBlobs: Array<VoiceBlobRef & { blockId: string }>;
  selectedBlobId: string | null;
  onSelectBlob: (id: string) => void;
  onUpdateBlobTranscript: (id: string, transcript: string) => void;
  onWeaveBlobIntoText: (id: string, text: string) => void;
  onDeleteBlob: (id: string) => void;
  onStopRecording?: () => void;
  onJumpToBlocks: (blockIds: string[]) => void;
  onDismissItem: (id: string) => void;
  pinnedQuestion: string | null;
  onPinQuestion: (question: string | null) => void;
  onOpenSystemContext: () => void;
}

export const RightMargin: React.FC<RightMarginProps> = ({
  activeTab,
  onChangeTab,
  delta,
  migration,
  pushbacks,
  architecture,
  workBreakdown,
  inlineAnchors,
  voiceBlobs,
  selectedBlobId,
  onSelectBlob,
  onUpdateBlobTranscript,
  onWeaveBlobIntoText,
  onDeleteBlob,
  onStopRecording,
  onJumpToBlocks,
  onDismissItem,
  pinnedQuestion,
  onPinQuestion,
  onOpenSystemContext,
}) => {
  const hasHighRisk = pushbacks.some((p) => p.severity === 'risk');

  const showDelta = activeTab === 'all' || activeTab === 'delta';
  const showPushback = activeTab === 'all' || activeTab === 'pushback';
  const showMigration = activeTab === 'all' || activeTab === 'migration';
  const showArchitecture = activeTab === 'all' || activeTab === 'architecture';
  const showTickets = activeTab === 'all' || activeTab === 'tickets';
  const showVoice = activeTab === 'voice' || (activeTab === 'all' && voiceBlobs.length > 0 && selectedBlobId !== null);

  return (
    <aside className="right-margin-rail" aria-label="Visual engineering lenses">
      <nav className="lens-tabs" aria-label="Margin lenses">
        <button
          type="button"
          className={`lens-tab ${activeTab === 'all' ? 'is-active' : ''}`}
          onClick={() => onChangeTab('all')}
          title="Glanceable overview of all active lenses"
        >
          <Sparkles size={12} />
          <span>All</span>
        </button>

        <button
          type="button"
          className={`lens-tab ${activeTab === 'pushback' ? 'is-active' : ''}`}
          onClick={() => onChangeTab('pushback')}
          title="Premise Pushback & Hypotheticals"
        >
          <ShieldAlert size={12} />
          <span>Push</span>
          {pushbacks.length > 0 && <em className="lens-count">{pushbacks.length}</em>}
          {hasHighRisk && <span className="lens-alert-dot" aria-label="Risk flagged" />}
        </button>

        <button
          type="button"
          className={`lens-tab ${activeTab === 'delta' ? 'is-active' : ''}`}
          onClick={() => onChangeTab('delta')}
          title="Current State vs. Delta"
        >
          <ArrowRightLeft size={12} />
          <span>Delta</span>
        </button>

        <button
          type="button"
          className={`lens-tab ${activeTab === 'migration' ? 'is-active' : ''}`}
          onClick={() => onChangeTab('migration')}
          title="Phased Migration Path"
        >
          <GitBranch size={12} />
          <span>Plan</span>
        </button>

        <button
          type="button"
          className={`lens-tab ${activeTab === 'architecture' ? 'is-active' : ''}`}
          onClick={() => onChangeTab('architecture')}
          title="Rough API Contracts & Architecture Sketch"
        >
          <Network size={12} />
          <span>API</span>
        </button>

        <button
          type="button"
          className={`lens-tab ${activeTab === 'tickets' ? 'is-active' : ''}`}
          onClick={() => onChangeTab('tickets')}
          title="Epic & Jira Ticket Breakdown"
        >
          <ListChecks size={12} />
          <span>Epic</span>
        </button>

        <button
          type="button"
          className={`lens-tab ${activeTab === 'voice' ? 'is-active' : ''}`}
          onClick={() => onChangeTab('voice')}
          title="Voice Blob Transcripts"
        >
          <Mic size={12} />
          {voiceBlobs.length > 0 && <em className="lens-count">{voiceBlobs.length}</em>}
        </button>
      </nav>

      <div className="margin-scroll-body">
        {/* Pinned deepening question compass */}
        {pinnedQuestion && (
          <div className="pinned-intent-pill">
            <Compass size={14} />
            <div>
              <span className="pinned-label">Exploring Question</span>
              <p>{pinnedQuestion}</p>
            </div>
            <button
              type="button"
              className="icon-dismiss"
              onClick={() => onPinQuestion(null)}
              aria-label="Clear pinned question"
            >
              <X size={13} />
            </button>
          </div>
        )}

        {/* Voice Blob side transcription card */}
        {showVoice && (
          <VoiceMarginCard
            blobs={voiceBlobs}
            selectedBlobId={selectedBlobId}
            onSelectBlob={onSelectBlob}
            onUpdateTranscript={onUpdateBlobTranscript}
            onWeaveIntoText={onWeaveBlobIntoText}
            onDeleteBlob={onDeleteBlob}
            onJumpToBlock={(bid) => onJumpToBlocks([bid])}
            onStopRecording={onStopRecording}
          />
        )}

        {/* Compact inline-highlights summary banner in All view */}
        {activeTab === 'all' && inlineAnchors.length > 0 && (
          <div className="inline-hint-strip">
            <Layers size={13} />
            <span>
              <strong>{inlineAnchors.length} inline highlights</strong> in your prose—hover or click
              underlined phrases to inspect without leaving the page.
            </span>
          </div>
        )}

        {/* 1. Premise Pushback & Hypotheticals */}
        {showPushback && (
          <>
            {pushbacks.map((pb) => (
              <section
                key={pb.id}
                className={`margin-card pushback-card severity-${pb.severity}`}
              >
                <div className="margin-card-head">
                  <span className={`pushback-badge severity-${pb.severity}`}>
                    <AlertTriangle size={11} />
                    {pb.category}
                  </span>
                  <div className="card-head-right">
                    <button
                      type="button"
                      className="anchor-pill-btn"
                      onClick={() =>
                        onJumpToBlocks(
                          pb.relatedBlockId ? [pb.blockId, pb.relatedBlockId] : [pb.blockId]
                        )
                      }
                    >
                      {pb.blockId}
                      {pb.relatedBlockId ? ` ↔ ${pb.relatedBlockId}` : ''}
                    </button>
                    <button
                      type="button"
                      className="icon-dismiss"
                      onClick={() => onDismissItem(pb.id)}
                      aria-label="Dismiss pushback"
                    >
                      <X size={13} />
                    </button>
                  </div>
                </div>

                <h4>{pb.title}</h4>
                <p className="margin-card-copy">{pb.challenge}</p>

                {pb.hypothetical && (
                  <div className="hypothetical-box">
                    <span className="hypo-eyebrow">What if · {pb.hypothetical.premise}</span>
                    <ul>
                      {pb.hypothetical.breaksOrChanges.map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {pb.questions && pb.questions.length > 0 && (
                  <div className="nudge-question-chips">
                    {pb.questions.map((q) => (
                      <button
                        key={q}
                        type="button"
                        className={`nudge-choice ${pinnedQuestion === q ? 'is-chosen' : ''}`}
                        onClick={() => onPinQuestion(pinnedQuestion === q ? null : q)}
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                )}
              </section>
            ))}

            {activeTab === 'pushback' && pushbacks.length === 0 && (
              <div className="empty-lens-card">
                <ShieldAlert size={16} />
                <p>No premise challenges flagged yet. Refresh lenses as your narrative grows.</p>
              </div>
            )}
          </>
        )}

        {/* 2. Current State vs. Delta */}
        {showDelta && delta && (
          <section className="margin-card delta-card">
            <div className="margin-card-head">
              <span className="section-eyebrow">Current State vs. Delta</span>
              <button
                type="button"
                className="text-clear-btn"
                onClick={onOpenSystemContext}
              >
                Edit Context
              </button>
            </div>

            <h4>{delta.title}</h4>
            {delta.summary && <p className="margin-card-copy">{delta.summary}</p>}

            <div className="delta-split">
              <div className="delta-col">
                <span className="mini-eyebrow">Already There ({delta.alreadyThere.length})</span>
                <div className="delta-list">
                  {delta.alreadyThere.map((item, i) => (
                    <div key={`${item.name}_${i}`} className="delta-row is-existing">
                      <div className="delta-row-top">
                        <span className={`area-badge area-${item.area.toLowerCase()}`}>
                          {item.area}
                        </span>
                        <code>{item.name}</code>
                      </div>
                      <p>{item.detail}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="delta-col">
                <span className="mini-eyebrow">Needs to Change ({delta.needsToChange.length})</span>
                <div className="delta-list">
                  {delta.needsToChange.map((item, i) => (
                    <button
                      key={`${item.name}_${i}`}
                      type="button"
                      className={`delta-row is-change change-${item.changeType}`}
                      onClick={() => item.blockId && onJumpToBlocks([item.blockId])}
                    >
                      <div className="delta-row-top">
                        <span className={`change-pill change-${item.changeType}`}>
                          {item.changeType === 'add'
                            ? '+ add'
                            : item.changeType === 'deprecate'
                              ? '− dep'
                              : '~ mod'}
                        </span>
                        <span className={`area-badge area-${item.area.toLowerCase()}`}>
                          {item.area}
                        </span>
                        <code>{item.name}</code>
                      </div>
                      <p>{item.detail}</p>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </section>
        )}

        {/* 3. Migration Path */}
        {showMigration && migration && (
          <section className="margin-card migration-card">
            <div className="margin-card-head">
              <span className="section-eyebrow">Migration Path</span>
              <span className="card-chip">{migration.steps.length} phases</span>
            </div>

            <h4>{migration.title}</h4>
            <p className="migration-strategy">{migration.strategy}</p>

            <div className="migration-stepper">
              {migration.steps.map((step) => (
                <button
                  key={`${step.phase}_${step.label}`}
                  type="button"
                  className="migration-step-row"
                  onClick={() => step.blockId && onJumpToBlocks([step.blockId])}
                >
                  <span className="migration-phase-num">{step.phase}</span>
                  <div className="migration-step-body">
                    <div className="migration-step-top">
                      <strong>{step.label}</strong>
                      <span className={`area-badge area-${step.owner.toLowerCase()}`}>
                        {step.owner}
                      </span>
                    </div>
                    <p>{step.detail}</p>
                    <div className="migration-step-meta">
                      <span className="step-kind-chip">{step.kind}</span>
                      <span className={`rollback-chip ${step.rollbackSafe ? 'is-safe' : 'is-point'}`}>
                        <CheckCircle2 size={10} />
                        {step.rollbackSafe ? 'Rollback safe' : 'One-way cleanup'}
                      </span>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* 4. Rough API Contracts & Architecture Sketch */}
        {showArchitecture && architecture && (
          <section className="margin-card arch-card">
            <div className="margin-card-head">
              <span className="section-eyebrow">Contracts & Architecture</span>
              <span className="card-chip">{architecture.contracts.length} shapes</span>
            </div>

            <h4>{architecture.title}</h4>
            {architecture.summary && <p className="margin-card-copy">{architecture.summary}</p>}

            <ArchitectureFlowSvg nodes={architecture.nodes} edges={architecture.edges} />

            <div className="contract-list">
              {architecture.contracts.map((c, idx) => (
                <div
                  key={`${c.name}_${idx}`}
                  className="contract-item"
                  onClick={() => c.blockId && onJumpToBlocks([c.blockId])}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && c.blockId) onJumpToBlocks([c.blockId]);
                  }}
                >
                  <div className="contract-top">
                    <span className={`contract-kind kind-${c.kind}`}>
                      {c.kind === 'http' ? 'HTTP' : c.kind === 'event' ? 'EVENT' : 'FE STATE'}
                    </span>
                    <span className={`contract-status status-${c.status}`}>{c.status}</span>
                  </div>
                  <code className="contract-name">{c.name}</code>
                  {c.requestOrInput && (
                    <div className="contract-io">
                      <span>in:</span> <code>{c.requestOrInput}</code>
                    </div>
                  )}
                  {c.responseOrOutput && (
                    <div className="contract-io">
                      <span>out:</span> <code>{c.responseOrOutput}</code>
                    </div>
                  )}
                  {c.feTouchpoint && (
                    <div className="contract-touch">FE touch: {c.feTouchpoint}</div>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* 5. Epic & Jira Ticket Breakdown */}
        {showTickets && workBreakdown && (
          <section className="margin-card tickets-card">
            <div className="margin-card-head">
              <span className="section-eyebrow">Epic & Ticket Slices</span>
              <span className="epic-key-chip">{workBreakdown.epicKey}</span>
            </div>

            <h4>{workBreakdown.epicTitle}</h4>

            <TicketDependencySvg
              tickets={workBreakdown.tickets}
              onSelectTicket={(t) => t.blockId && onJumpToBlocks([t.blockId])}
            />

            <div className="ticket-list">
              {workBreakdown.tickets.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className="ticket-row"
                  onClick={() => t.blockId && onJumpToBlocks([t.blockId])}
                >
                  <div className="ticket-row-top">
                    <div className="ticket-id-group">
                      <code className="ticket-id">{t.id}</code>
                      <span className={`area-badge area-${t.area.toLowerCase()}`}>{t.area}</span>
                    </div>
                    <div className="ticket-meta-right">
                      <span className="ticket-phase-chip">P{t.phase}</span>
                      <span className="ticket-size-chip">{t.size}</span>
                    </div>
                  </div>
                  <strong>{t.title}</strong>
                  {t.summary && <p>{t.summary}</p>}
                  {t.dependsOn.length > 0 && (
                    <span className="ticket-deps">
                      Depends on: {t.dependsOn.join(', ')}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
    </aside>
  );
};
