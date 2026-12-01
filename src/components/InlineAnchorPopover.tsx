import React from 'react';
import { ArrowUpRight, Pin, X } from 'lucide-react';
import type { InlineAnchorAugmentation, LensKind } from '../harness/types';

export interface PopoverCoords {
  top: number;
  left: number;
  placement: 'above' | 'below';
}

interface InlineAnchorPopoverProps {
  anchor: InlineAnchorAugmentation;
  coords: PopoverCoords;
  pinned: boolean;
  onMouseEnter: () => void;
  onMouseLeave: () => void;
  onClose: () => void;
  onOpenInMargin: (lens: LensKind, blockId: string) => void;
}

const KIND_LABELS: Record<InlineAnchorAugmentation['kind'], string> = {
  'existing-fe': 'FE Currently Uses',
  delta: 'System Delta',
  contract: 'Rough Contract',
  pushback: 'Premise Pushback',
  migration: 'Migration Step',
  ticket: 'Ticket Slice',
};

export const InlineAnchorPopover: React.FC<InlineAnchorPopoverProps> = ({
  anchor,
  coords,
  pinned,
  onMouseEnter,
  onMouseLeave,
  onClose,
  onOpenInMargin,
}) => {
  const targetLens: LensKind = anchor.targetLens ?? 'delta';

  return (
    <div
      className={`inline-anchor-popover kind-${anchor.kind} placement-${coords.placement} ${pinned ? 'is-pinned' : ''}`}
      style={{ top: coords.top, left: coords.left }}
      role="dialog"
      aria-label={anchor.title}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
    >
      <div className="popover-head">
        <span className={`popover-kind-pill kind-${anchor.kind}`}>
          {anchor.label || KIND_LABELS[anchor.kind]}
        </span>
        <div className="popover-head-right">
          {pinned && (
            <span className="popover-pin-badge" title="Pinned open">
              <Pin size={10} />
            </span>
          )}
          <button
            type="button"
            className="icon-dismiss"
            onClick={onClose}
            aria-label="Close detail popover"
          >
            <X size={13} />
          </button>
        </div>
      </div>

      <h5 className="popover-title">{anchor.title}</h5>

      <ul className="popover-details">
        {anchor.details.map((line, i) => (
          <li key={i}>{line}</li>
        ))}
      </ul>

      {anchor.codeChips && anchor.codeChips.length > 0 && (
        <div className="popover-chips">
          {anchor.codeChips.map((chip) => (
            <code key={chip} className="popover-code-chip">
              {chip}
            </code>
          ))}
        </div>
      )}

      <div className="popover-foot">
        <span className="popover-phrase-ref">“{anchor.phrase}”</span>
        <button
          type="button"
          className="popover-jump-btn"
          onClick={() => {
            onOpenInMargin(targetLens, anchor.blockId);
            onClose();
          }}
        >
          <span>Open in Margin</span>
          <ArrowUpRight size={12} />
        </button>
      </div>
    </div>
  );
};
