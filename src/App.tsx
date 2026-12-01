import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import TextAlign from '@tiptap/extension-text-align';
import TextStyle from '@tiptap/extension-text-style';
import FontFamily from '@tiptap/extension-font-family';
import Highlight from '@tiptap/extension-highlight';
import Placeholder from '@tiptap/extension-placeholder';

import { BlockIdExtension } from './editor/BlockIdExtension';
import { VoiceBlobExtension } from './editor/VoiceBlobExtension';
import { InlineAnchorExtension, inlineAnchorPluginKey } from './editor/InlineAnchorExtension';
import { extractSnapshot } from './editor/snapshot';
import { startVoiceCapture, type VoiceSessionHandle } from './editor/voiceCapture';
import {
  createDefaultHarness,
  runAugmentationModel,
  type ArchitectureContractAugmentation,
  type DocumentSnapshot,
  type HarnessState,
  type InlineAnchorAugmentation,
  type LensKind,
  type LlmConfig,
  type McpToolCall,
  type MigrationPlanAugmentation,
  type PushbackAugmentation,
  type SystemContext,
  type SystemDeltaAugmentation,
  type VoiceBlobRef,
  type WorkBreakdownAugmentation,
} from './harness';
import { Toolbar } from './components/Toolbar';
import { LeftMarginSpine, type BlockRectInfo } from './components/LeftMarginSpine';
import { RightMargin, type MarginTab } from './components/RightMargin';
import { InlineAnchorPopover, type PopoverCoords } from './components/InlineAnchorPopover';
import { SystemContextDrawer } from './components/SystemContextDrawer';
import { SettingsModal } from './components/SettingsModal';
import { HarnessInspectorModal } from './components/HarnessInspectorModal';
import { SAMPLE_DOC_JSON, SAMPLE_SYSTEM_CONTEXT, SAMPLE_TITLE } from './data/sampleDocument';

const CONFIG_STORAGE_KEY = 'idea_processor_llm_config_v1';
const CONTEXT_STORAGE_KEY = 'idea_processor_system_context_v1';

const DEFAULT_CONFIG: LlmConfig = {
  provider: 'local',
  apiKey: '',
  model: 'idea-heuristic-v1',
  baseUrl: '',
  enabledLenses: ['delta', 'migration', 'pushback', 'architecture', 'tickets', 'anchors'],
};

function loadConfig(): LlmConfig {
  try {
    const raw = localStorage.getItem(CONFIG_STORAGE_KEY);
    if (!raw) return DEFAULT_CONFIG;
    const parsed = JSON.parse(raw) as Partial<LlmConfig>;
    return {
      ...DEFAULT_CONFIG,
      ...parsed,
      enabledLenses:
        Array.isArray(parsed.enabledLenses) && parsed.enabledLenses.length > 0
          ? parsed.enabledLenses
          : DEFAULT_CONFIG.enabledLenses,
    };
  } catch {
    return DEFAULT_CONFIG;
  }
}

function loadSystemContext(): SystemContext | null {
  try {
    const raw = localStorage.getItem(CONTEXT_STORAGE_KEY);
    if (raw === null) return SAMPLE_SYSTEM_CONTEXT;
    if (raw === 'null') return null;
    return JSON.parse(raw) as SystemContext;
  } catch {
    return SAMPLE_SYSTEM_CONTEXT;
  }
}

function countNonEmptyLines(text: string | undefined): number {
  if (!text) return 0;
  return text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean).length;
}

export const App: React.FC = () => {
  const harnessRef = useRef(createDefaultHarness());
  const pageSheetRef = useRef<HTMLDivElement | null>(null);
  const voiceSessionRef = useRef<VoiceSessionHandle | null>(null);
  const popoverCloseTimerRef = useRef<number | null>(null);

  const [title, setTitle] = useState(SAMPLE_TITLE);
  const [config, setConfig] = useState<LlmConfig>(loadConfig);
  const [systemContext, setSystemContext] = useState<SystemContext | null>(loadSystemContext);
  const [harnessState, setHarnessState] = useState<HarnessState>(() =>
    harnessRef.current.getState()
  );
  const [snapshot, setSnapshot] = useState<DocumentSnapshot>({
    docId: 'idea-doc-1',
    title: SAMPLE_TITLE,
    blocks: [],
    activeBlockId: null,
    wordCount: 0,
    updatedAt: Date.now(),
  });

  const [marginTab, setMarginTab] = useState<MarginTab>('all');
  const [selectedBlobId, setSelectedBlobId] = useState<string | null>(null);
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [inlineHintsEnabled, setInlineHintsEnabled] = useState(true);
  const [statusToast, setStatusToast] = useState<string | null>(null);
  const [showContextDrawer, setShowContextDrawer] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showInspector, setShowInspector] = useState(false);
  const [pinnedQuestion, setPinnedQuestion] = useState<string | null>(null);

  const [highlightedBlockIds, setHighlightedBlockIds] = useState<string[]>([]);
  const [hoveredBlockIds, setHoveredBlockIds] = useState<string[]>([]);
  const [blockRects, setBlockRects] = useState<Record<string, BlockRectInfo>>({});
  const [pageHeight, setPageHeight] = useState(740);

  // Active inline phrase popover state (hover or pinned click)
  const [activePopover, setActivePopover] = useState<{
    anchorId: string;
    coords: PopoverCoords;
    pinned: boolean;
  } | null>(null);

  // Subscribe to harness state & expose global MCP bridge
  useEffect(() => {
    const harness = harnessRef.current;
    const unsub = harness.subscribe(setHarnessState);
    (window as unknown as Record<string, unknown>).__IDEA_HARNESS__ = {
      listTools: () => harness.listTools(),
      callTool: (call: McpToolCall) => harness.callTool(call),
      getSnapshot: () => harness.getSnapshot(),
      getSystemContext: () => harness.getSystemContext(),
      handleJsonRpc: (req: Parameters<typeof harness.handleJsonRpc>[0]) =>
        harness.handleJsonRpc(req),
    };
    return unsub;
  }, []);

  const showToast = useCallback((msg: string) => {
    setStatusToast(msg);
    window.setTimeout(() => {
      setStatusToast((curr) => (curr === msg ? null : curr));
    }, 4200);
  }, []);

  const handleSelectBlob = useCallback((blobId: string) => {
    setSelectedBlobId(blobId);
    setMarginTab('voice');
  }, []);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
      }),
      Underline,
      TextStyle,
      FontFamily,
      Highlight.configure({ multicolor: true }),
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      Placeholder.configure({
        placeholder:
          'Tell the story of what you want to build—messy narrative welcome. Your words stay yours while engineering lenses map deltas, contracts, pushback, and rollout steps in the margin.',
      }),
      BlockIdExtension,
      VoiceBlobExtension.configure({
        onSelectBlob: handleSelectBlob,
      }),
      InlineAnchorExtension,
    ],
    content: SAMPLE_DOC_JSON,
    editorProps: {
      attributes: {
        class: 'paper-prosemirror',
        spellcheck: 'true',
      },
    },
  });

  // Measure DOM block positions for left-margin signal spine & tension arcs
  const measureBlocks = useCallback(() => {
    const sheet = pageSheetRef.current;
    if (!sheet) return;
    const sheetRect = sheet.getBoundingClientRect();
    const nodes = sheet.querySelectorAll<HTMLElement>('[data-block-id]');
    const nextRects: Record<string, BlockRectInfo> = {};

    nodes.forEach((el) => {
      const id = el.getAttribute('data-block-id');
      if (!id) return;
      const r = el.getBoundingClientRect();
      const top = r.top - sheetRect.top;
      nextRects[id] = {
        top,
        height: r.height,
        midY: top + r.height / 2,
      };
    });

    setBlockRects(nextRects);
    setPageHeight(sheet.offsetHeight);
  }, []);

  // Run the augmentation pipeline (Local Engine or BYO-LLM) through the MCP harness
  const runAnalysis = useCallback(
    async (snap: DocumentSnapshot, ctx: SystemContext | null, cfg: LlmConfig) => {
      if (snap.blocks.length === 0) return;
      setIsAnalyzing(true);
      try {
        const harness = harnessRef.current;
        harness.setSnapshot(snap);
        harness.setSystemContext(ctx);
        const tools = harness.listTools(cfg.enabledLenses);
        const toolCalls = await runAugmentationModel(cfg, snap, ctx, tools);
        harness.callToolsBatch(toolCalls, { clearLenses: cfg.enabledLenses });
        if (cfg.provider !== 'local' && toolCalls.length === 0) {
          showToast('Model responded without calling any Idea Processor tools.');
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        showToast(message);
      } finally {
        setIsAnalyzing(false);
      }
    },
    [showToast]
  );

  // Sync editor -> snapshot + debounced auto-refresh for Local Engine
  useEffect(() => {
    if (!editor) return;
    let debounceTimer: number | undefined;

    const syncNow = (shouldTriggerLocal: boolean) => {
      const snap = extractSnapshot(editor, title);
      setSnapshot(snap);
      harnessRef.current.setSnapshot(snap);
      harnessRef.current.setSystemContext(systemContext);
      requestAnimationFrame(measureBlocks);

      if (shouldTriggerLocal && config.provider === 'local') {
        window.clearTimeout(debounceTimer);
        debounceTimer = window.setTimeout(() => {
          void runAnalysis(snap, systemContext, config);
        }, 460);
      }
    };

    const onUpdate = () => syncNow(true);
    const onSelection = () => syncNow(false);

    editor.on('update', onUpdate);
    editor.on('selectionUpdate', onSelection);

    const initialSnap = extractSnapshot(editor, title);
    setSnapshot(initialSnap);
    harnessRef.current.setSnapshot(initialSnap);
    harnessRef.current.setSystemContext(systemContext);
    requestAnimationFrame(measureBlocks);
    void runAnalysis(initialSnap, systemContext, config);

    return () => {
      window.clearTimeout(debounceTimer);
      editor.off('update', onUpdate);
      editor.off('selectionUpdate', onSelection);
    };
  }, [editor, title, config, systemContext, measureBlocks, runAnalysis]);

  // Re-measure on resize
  useEffect(() => {
    const sheet = pageSheetRef.current;
    if (!sheet) return;
    const ro = new ResizeObserver(() => measureBlocks());
    ro.observe(sheet);
    window.addEventListener('resize', measureBlocks);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measureBlocks);
    };
  }, [measureBlocks]);

  // Partition augmentations by lens
  const delta = useMemo(
    () =>
      harnessState.augmentations.find(
        (a): a is SystemDeltaAugmentation => a.lens === 'delta'
      ) ?? null,
    [harnessState.augmentations]
  );

  const migration = useMemo(
    () =>
      harnessState.augmentations.find(
        (a): a is MigrationPlanAugmentation => a.lens === 'migration'
      ) ?? null,
    [harnessState.augmentations]
  );

  const pushbacks = useMemo(
    () =>
      harnessState.augmentations.filter(
        (a): a is PushbackAugmentation => a.lens === 'pushback'
      ),
    [harnessState.augmentations]
  );

  const architecture = useMemo(
    () =>
      harnessState.augmentations.find(
        (a): a is ArchitectureContractAugmentation => a.lens === 'architecture'
      ) ?? null,
    [harnessState.augmentations]
  );

  const workBreakdown = useMemo(
    () =>
      harnessState.augmentations.find(
        (a): a is WorkBreakdownAugmentation => a.lens === 'tickets'
      ) ?? null,
    [harnessState.augmentations]
  );

  const inlineAnchors = useMemo(
    () =>
      harnessState.augmentations.filter(
        (a): a is InlineAnchorAugmentation => a.surface === 'inline-anchor'
      ),
    [harnessState.augmentations]
  );

  const voiceBlobs = useMemo(() => {
    const list: Array<VoiceBlobRef & { blockId: string }> = [];
    snapshot.blocks.forEach((b) => {
      b.voiceBlobs?.forEach((vb) => list.push({ ...vb, blockId: b.id }));
    });
    return list;
  }, [snapshot.blocks]);

  // Push non-destructive ProseMirror inline decorations into the editor plugin
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    const tr = editor.state.tr.setMeta(inlineAnchorPluginKey, {
      anchors: inlineHintsEnabled ? inlineAnchors : [],
      activeAnchorId: activePopover?.anchorId ?? null,
    });
    editor.view.dispatch(tr);
  }, [editor, inlineAnchors, inlineHintsEnabled, activePopover?.anchorId]);

  // Dismiss pinned popover on Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActivePopover(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Subtle focus ring on referenced blocks
  useEffect(() => {
    const sheet = pageSheetRef.current;
    if (!sheet) return;
    const focusSet = new Set<string>([...highlightedBlockIds, ...hoveredBlockIds]);
    sheet.querySelectorAll<HTMLElement>('[data-block-id]').forEach((el) => {
      const id = el.getAttribute('data-block-id') ?? '';
      el.classList.toggle('is-block-focused', focusSet.has(id));
    });
  }, [highlightedBlockIds, hoveredBlockIds, snapshot]);

  const jumpToBlocks = useCallback((blockIds: string[]) => {
    if (blockIds.length === 0) return;
    setHighlightedBlockIds(blockIds);
    const firstEl = pageSheetRef.current?.querySelector<HTMLElement>(
      `[data-block-id="${blockIds[0]}"]`
    );
    firstEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    window.setTimeout(() => {
      setHighlightedBlockIds([]);
    }, 2400);
  }, []);

  const openLensForBlock = useCallback(
    (lens: LensKind, blockIds: string[]) => {
      const tabMap: Record<LensKind, MarginTab> = {
        delta: 'delta',
        migration: 'migration',
        pushback: 'pushback',
        architecture: 'architecture',
        tickets: 'tickets',
        anchors: 'all',
      };
      setMarginTab(tabMap[lens] ?? 'all');
      jumpToBlocks(blockIds);
    },
    [jumpToBlocks]
  );

  // Compute popover placement relative to .paper-sheet for a hovered/clicked anchor span
  const computePopoverCoords = useCallback((el: HTMLElement): PopoverCoords | null => {
    const sheet = pageSheetRef.current;
    if (!sheet) return null;
    const sheetRect = sheet.getBoundingClientRect();
    const elRect = el.getBoundingClientRect();
    const popoverWidth = 316;
    const rawLeft = elRect.left - sheetRect.left + elRect.width / 2 - popoverWidth / 2;
    const clampedLeft = Math.max(16, Math.min(sheetRect.width - popoverWidth - 16, rawLeft));

    const spaceAbove = elRect.top - sheetRect.top;
    const placement: 'above' | 'below' = spaceAbove > 210 ? 'above' : 'below';
    const top =
      placement === 'above'
        ? elRect.top - sheetRect.top - 10
        : elRect.bottom - sheetRect.top + 10;

    return { top, left: clampedLeft, placement };
  }, []);

  const cancelPopoverClose = () => {
    if (popoverCloseTimerRef.current !== null) {
      window.clearTimeout(popoverCloseTimerRef.current);
      popoverCloseTimerRef.current = null;
    }
  };

  const schedulePopoverClose = () => {
    cancelPopoverClose();
    popoverCloseTimerRef.current = window.setTimeout(() => {
      setActivePopover((curr) => (curr && !curr.pinned ? null : curr));
    }, 180);
  };

  const handlePaperMouseOver = (e: React.MouseEvent) => {
    if (!inlineHintsEnabled) return;
    const target = (e.target as HTMLElement).closest<HTMLElement>('[data-anchor-id]');
    if (!target) return;
    const anchorId = target.getAttribute('data-anchor-id');
    if (!anchorId) return;

    cancelPopoverClose();
    setActivePopover((curr) => {
      if (curr?.pinned && curr.anchorId !== anchorId) return curr;
      const coords = computePopoverCoords(target);
      if (!coords) return curr;
      return { anchorId, coords, pinned: curr?.pinned ?? false };
    });
  };

  const handlePaperMouseOut = (e: React.MouseEvent) => {
    const fromAnchor = (e.target as HTMLElement).closest<HTMLElement>('[data-anchor-id]');
    if (!fromAnchor) return;
    const related = e.relatedTarget as HTMLElement | null;
    if (related?.closest('.inline-anchor-popover') || related?.closest('[data-anchor-id]')) {
      return;
    }
    schedulePopoverClose();
  };

  const handlePaperClick = (e: React.MouseEvent) => {
    if (!inlineHintsEnabled) return;
    const target = (e.target as HTMLElement).closest<HTMLElement>('[data-anchor-id]');
    if (target) {
      const anchorId = target.getAttribute('data-anchor-id');
      if (!anchorId) return;
      const coords = computePopoverCoords(target);
      if (!coords) return;
      cancelPopoverClose();
      setActivePopover((curr) =>
        curr?.pinned && curr.anchorId === anchorId
          ? null
          : { anchorId, coords, pinned: true }
      );
      return;
    }

    // Clicking outside a highlight dismisses pinned popover
    if (activePopover?.pinned) {
      setActivePopover(null);
    }
  };

  // Voice Blob insertion & live capture at cursor
  const handleToggleVoiceBlob = useCallback(async () => {
    if (!editor) return;

    if (isRecordingVoice && voiceSessionRef.current) {
      voiceSessionRef.current.stop();
      voiceSessionRef.current = null;
      setIsRecordingVoice(false);
      return;
    }

    const blobId = `vb_${Date.now().toString(36)}`;
    editor
      .chain()
      .focus()
      .insertVoiceBlob({ id: blobId, status: 'recording', durationSec: 0 })
      .run();
    setSelectedBlobId(blobId);
    setMarginTab('voice');
    setIsRecordingVoice(true);

    const session = await startVoiceCapture({
      blobId,
      onTranscriptUpdate: (transcript, durationSec) => {
        editor.commands.updateVoiceBlob(blobId, { transcript, durationSec, status: 'recording' });
      },
      onFinish: (finalTranscript, durationSec) => {
        editor.commands.updateVoiceBlob(blobId, {
          transcript: finalTranscript,
          durationSec,
          status: 'raw',
        });
        setIsRecordingVoice(false);
      },
      onStatusNotice: showToast,
    });

    voiceSessionRef.current = session;
  }, [editor, isRecordingVoice, showToast]);

  const handleSaveConfig = useCallback(
    (next: LlmConfig) => {
      setConfig(next);
      try {
        localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      if (editor) {
        const snap = extractSnapshot(editor, title);
        void runAnalysis(snap, systemContext, next);
      }
    },
    [editor, title, systemContext, runAnalysis]
  );

  const handleSaveSystemContext = useCallback(
    (next: SystemContext | null) => {
      setSystemContext(next);
      try {
        localStorage.setItem(CONTEXT_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      if (editor) {
        const snap = extractSnapshot(editor, title);
        void runAnalysis(snap, next, config);
      }
      showToast(
        next ? `System context updated (${next.repoName || 'attached'}).` : 'System context cleared.'
      );
    },
    [editor, title, config, runAnalysis, showToast]
  );

  const handleDispatchExternalTool = useCallback(
    (call: McpToolCall) => {
      const res = harnessRef.current.callTool(call);
      if (call.name === 'emit_inline_anchor' && res.ok) {
        setInlineHintsEnabled(true);
      }
      showToast(res.message);
    },
    [showToast]
  );

  const activeAnchorObj = activePopover
    ? inlineAnchors.find((a) => a.id === activePopover.anchorId) ?? null
    : null;

  const systemContextLabel = useMemo(() => {
    if (!systemContext) return 'System Context';
    const feCount = countNonEmptyLines(systemContext.frontendUsage);
    const apiCount = countNonEmptyLines(systemContext.backendApis);
    if (feCount > 0 || apiCount > 0) {
      return `Context · ${feCount} FE · ${apiCount} API`;
    }
    return systemContext.repoName || 'System Context';
  }, [systemContext]);

  return (
    <div className="app-shell">
      <Toolbar
        editor={editor}
        title={title}
        onTitleChange={setTitle}
        wordCount={snapshot.wordCount}
        isRecordingVoice={isRecordingVoice}
        onToggleVoiceBlob={() => void handleToggleVoiceBlob()}
        isAnalyzing={isAnalyzing}
        onAnalyzeNow={() => {
          if (editor) void runAnalysis(extractSnapshot(editor, title), systemContext, config);
        }}
        inlineHintsEnabled={inlineHintsEnabled}
        onToggleInlineHints={() => {
          setInlineHintsEnabled((v) => !v);
          setActivePopover(null);
        }}
        inlineAnchorCount={inlineAnchors.length}
        hasSystemContext={Boolean(systemContext)}
        systemContextLabel={systemContextLabel}
        onOpenSystemContext={() => setShowContextDrawer(true)}
        provider={config.provider}
        onOpenSettings={() => setShowSettings(true)}
        onOpenInspector={() => setShowInspector(true)}
        toolCallCount={harnessState.toolLog.length}
      />

      {statusToast && (
        <div className="status-toast" role="status">
          {statusToast}
        </div>
      )}

      <main className="workspace-grid">
        <LeftMarginSpine
          blockRects={blockRects}
          pageHeight={pageHeight}
          pushbacks={pushbacks}
          delta={delta}
          inlineAnchors={inlineAnchors}
          activeBlockId={snapshot.activeBlockId}
          hoveredBlockId={hoveredBlockIds[0] ?? null}
          onHoverBlocks={setHoveredBlockIds}
          onSelectMarginSignal={openLensForBlock}
        />

        <section className="paper-column" aria-label="Feature narrative canvas">
          <div className="paper-sheet" ref={pageSheetRef}>
            <div
              className="paper-content-layer"
              onMouseOver={handlePaperMouseOver}
              onMouseOut={handlePaperMouseOut}
              onClick={handlePaperClick}
            >
              <EditorContent editor={editor} />
            </div>

            {activeAnchorObj && activePopover && inlineHintsEnabled && (
              <InlineAnchorPopover
                anchor={activeAnchorObj}
                coords={activePopover.coords}
                pinned={activePopover.pinned}
                onMouseEnter={cancelPopoverClose}
                onMouseLeave={() => {
                  if (!activePopover.pinned) schedulePopoverClose();
                }}
                onClose={() => setActivePopover(null)}
                onOpenInMargin={(lens, bid) => openLensForBlock(lens, [bid])}
              />
            )}
          </div>

          <footer className="paper-footer-note">
            <span>Faithful prose · agents challenge in margins, never rewrite your words</span>
            <span>·</span>
            <span>{snapshot.blocks.length} blocks</span>
            {inlineAnchors.length > 0 && (
              <>
                <span>·</span>
                <span>{inlineAnchors.length} inline links</span>
              </>
            )}
            {voiceBlobs.length > 0 && (
              <>
                <span>·</span>
                <span>
                  {voiceBlobs.length} voice blob{voiceBlobs.length > 1 ? 's' : ''}
                </span>
              </>
            )}
          </footer>
        </section>

        <RightMargin
          activeTab={marginTab}
          onChangeTab={setMarginTab}
          snapshot={snapshot}
          delta={delta}
          migration={migration}
          pushbacks={pushbacks}
          architecture={architecture}
          workBreakdown={workBreakdown}
          inlineAnchors={inlineAnchors}
          voiceBlobs={voiceBlobs}
          selectedBlobId={selectedBlobId}
          onSelectBlob={setSelectedBlobId}
          onUpdateBlobTranscript={(id, transcript) => {
            editor?.commands.updateVoiceBlob(id, { transcript });
          }}
          onWeaveBlobIntoText={(id, text) => {
            editor?.commands.replaceVoiceBlobWithText(id, text);
            setSelectedBlobId(null);
            showToast('Refined voice note woven into your narrative.');
          }}
          onDeleteBlob={(id) => {
            editor?.commands.deleteVoiceBlob(id);
            if (selectedBlobId === id) setSelectedBlobId(null);
          }}
          onStopRecording={isRecordingVoice ? () => void handleToggleVoiceBlob() : undefined}
          onJumpToBlocks={jumpToBlocks}
          onDismissItem={(id) => harnessRef.current.dismissAugmentation(id)}
          pinnedQuestion={pinnedQuestion}
          onPinQuestion={setPinnedQuestion}
          onOpenSystemContext={() => setShowContextDrawer(true)}
        />
      </main>

      {showContextDrawer && (
        <SystemContextDrawer
          context={systemContext}
          onSave={handleSaveSystemContext}
          onClose={() => setShowContextDrawer(false)}
        />
      )}

      {showSettings && (
        <SettingsModal
          config={config}
          onSave={handleSaveConfig}
          onClose={() => setShowSettings(false)}
        />
      )}

      {showInspector && (
        <HarnessInspectorModal
          harnessState={harnessState}
          snapshot={snapshot}
          onDispatchToolCall={handleDispatchExternalTool}
          onClose={() => setShowInspector(false)}
        />
      )}
    </div>
  );
};

export default App;
