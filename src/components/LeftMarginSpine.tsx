import React from 'react';
import type {
  InlineAnchorAugmentation,
  LensKind,
  PushbackAugmentation,
  SystemDeltaAugmentation,
} from '../harness/types';

export interface BlockRectInfo {
  top: number;
  height: number;
  midY: number;
}

interface LeftMarginSpineProps {
  blockRects: Record<string, BlockRectInfo>;
  pageHeight: number;
  pushbacks: PushbackAugmentation[];
  delta: SystemDeltaAugmentation | null;
  inlineAnchors: InlineAnchorAugmentation[];
  activeBlockId: string | null;
  hoveredBlockId: string | null;
  onHoverBlocks: (blockIds: string[]) => void;
  onSelectMarginSignal: (lens: LensKind, blockIds: string[]) => void;
}

export const LeftMarginSpine: React.FC<LeftMarginSpineProps> = ({
  blockRects,
  pageHeight,
  pushbacks,
  delta,
  inlineAnchors,
  activeBlockId,
  hoveredBlockId,
  onHoverBlocks,
  onSelectMarginSignal,
}) => {
  const svgWidth = 104;
  const svgHeight = Math.max(pageHeight, 520);

  // Build tension arcs from pushbacks that connect two blocks
  const tensionArcs = pushbacks.filter((p) => p.relatedBlockId && blockRects[p.blockId] && blockRects[p.relatedBlockId]);

  // Group per-block signal badges along the left gutter
  const blockIds = Object.keys(blockRects);

  return (
    <aside className="left-margin-rail" aria-label="Narrative signal spine">
      <div className="left-margin-inner" style={{ height: svgHeight }}>
        {/* Curved SVG tension arcs connecting premise blocks to impacted blocks */}
        <svg
          className="thread-arcs-svg"
          width={svgWidth}
          height={svgHeight}
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
        >
          {tensionArcs.map((pb, idx) => {
            const a = blockRects[pb.blockId];
            const b = blockRects[pb.relatedBlockId!];
            if (!a || !b) return null;

            const y1 = a.midY;
            const y2 = b.midY;
            const span = Math.abs(y2 - y1);
            const curveDepth = Math.min(64, 24 + idx * 14 + span * 0.08);
            const xEdge = svgWidth - 26;
            const ctrlX = Math.max(8, xEdge - curveDepth);

            const isFocused =
              hoveredBlockId === pb.blockId ||
              hoveredBlockId === pb.relatedBlockId ||
              activeBlockId === pb.blockId;

            const stroke =
              pb.severity === 'risk'
                ? '#b84a2d'
                : pb.severity === 'tradeoff'
                  ? '#9c6644'
                  : '#3d5a6c';

            const d = `M ${xEdge} ${y1} C ${ctrlX} ${y1}, ${ctrlX} ${y2}, ${xEdge} ${y2}`;

            return (
              <g
                key={pb.id}
                className="thread-arc-group"
                onMouseEnter={() => onHoverBlocks([pb.blockId, pb.relatedBlockId!])}
                onMouseLeave={() => onHoverBlocks([])}
                onClick={() => onSelectMarginSignal('pushback', [pb.blockId, pb.relatedBlockId!])}
              >
                <title>{`Tension: ${pb.title}`}</title>
                <path d={d} fill="none" stroke="transparent" strokeWidth={12} />
                <path
                  d={d}
                  fill="none"
                  stroke={stroke}
                  strokeWidth={isFocused ? 2.2 : 1.3}
                  strokeDasharray={pb.severity === 'risk' ? undefined : '4 3'}
                  opacity={isFocused ? 0.92 : 0.42}
                />
                <circle cx={xEdge} cy={y1} r={isFocused ? 3.8 : 2.6} fill={stroke} opacity={0.85} />
                <circle cx={xEdge} cy={y2} r={isFocused ? 3.8 : 2.6} fill={stroke} opacity={0.6} />
              </g>
            );
          })}
        </svg>

        {/* Per-block edge ticks for pushbacks, deltas, and inline anchors */}
        {blockIds.map((bid) => {
          const rect = blockRects[bid];
          const blockPushbacks = pushbacks.filter((p) => p.blockId === bid);
          const blockDeltas = (delta?.needsToChange ?? []).filter((d) => d.blockId === bid);
          const blockAnchors = inlineAnchors.filter((a) => a.blockId === bid);

          if (blockPushbacks.length === 0 && blockDeltas.length === 0 && blockAnchors.length === 0) {
            return null;
          }

          const hasRisk = blockPushbacks.some((p) => p.severity === 'risk');
          const primaryLens: LensKind =
            blockPushbacks.length > 0
              ? 'pushback'
              : blockDeltas.length > 0
                ? 'delta'
                : blockAnchors[0]?.targetLens ?? 'delta';

          const isCursorHere = activeBlockId === bid;

          return (
            <div
              key={bid}
              className={`spine-block-markers ${isCursorHere ? 'is-cursor' : ''}`}
              style={{ top: rect.top + 5 }}
            >
              {blockPushbacks.length > 0 && (
                <button
                  type="button"
                  className={`spine-pip ${hasRisk ? 'pip-risk' : 'pip-tradeoff'}`}
                  title={`${blockPushbacks.length} premise pushback(s) — click to inspect`}
                  onMouseEnter={() => onHoverBlocks([bid])}
                  onMouseLeave={() => onHoverBlocks([])}
                  onClick={() => onSelectMarginSignal('pushback', [bid])}
                >
                  !
                </button>
              )}
              {blockDeltas.length > 0 && (
                <button
                  type="button"
                  className="spine-pip pip-delta"
                  title={`${blockDeltas.length} system delta item(s) anchored here`}
                  onMouseEnter={() => onHoverBlocks([bid])}
                  onMouseLeave={() => onHoverBlocks([])}
                  onClick={() => onSelectMarginSignal('delta', [bid])}
                >
                  Δ
                </button>
              )}
              {blockPushbacks.length === 0 && blockDeltas.length === 0 && blockAnchors.length > 0 && (
                <button
                  type="button"
                  className="spine-pip pip-anchor"
                  title={`${blockAnchors.length} inline highlight(s) in this paragraph`}
                  onMouseEnter={() => onHoverBlocks([bid])}
                  onMouseLeave={() => onHoverBlocks([])}
                  onClick={() => onSelectMarginSignal(primaryLens, [bid])}
                >
                  ·
                </button>
              )}
            </div>
          );
        })}
      </div>
    </aside>
  );
};
