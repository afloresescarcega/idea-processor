import { Extension } from '@tiptap/core';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import type { InlineAnchorAugmentation } from '../harness/types';

export interface InlineAnchorMeta {
  anchors?: InlineAnchorAugmentation[];
  activeAnchorId?: string | null;
}

interface InlineAnchorPluginState {
  anchors: InlineAnchorAugmentation[];
  activeAnchorId: string | null;
  decorations: DecorationSet;
}

export const inlineAnchorPluginKey = new PluginKey<InlineAnchorPluginState>('inlineAnchors');

/**
 * Finds the exact ProseMirror document range [from, to] for `phrase` inside a block
 * while safely stepping over inline atomic nodes like `voiceBlob`.
 */
function findPhraseRangeInBlock(
  blockNode: ProseMirrorNode,
  blockPos: number,
  phrase: string
): { from: number; to: number } | null {
  const needle = phrase.trim().toLowerCase();
  if (!needle) return null;

  const chars: string[] = [];
  const docPositions: number[] = [];

  blockNode.descendants((child, relPos) => {
    if (child.isText && child.text) {
      const basePos = blockPos + 1 + relPos;
      for (let i = 0; i < child.text.length; i++) {
        chars.push(child.text[i]);
        docPositions.push(basePos + i);
      }
    } else if (child.isInline && child.isAtom) {
      // Represent inline atomic nodes (e.g. voiceBlob) as a single space separator
      chars.push(' ');
      docPositions.push(-1);
    }
  });

  const haystack = chars.join('').toLowerCase();
  const startIdx = haystack.indexOf(needle);
  if (startIdx < 0) return null;

  const endIdx = startIdx + needle.length - 1;
  const from = docPositions[startIdx];
  const toLast = docPositions[endIdx];
  if (from === undefined || toLast === undefined || from < 0 || toLast < 0) return null;

  return { from, to: toLast + 1 };
}

function buildDecorations(
  doc: ProseMirrorNode,
  anchors: InlineAnchorAugmentation[],
  activeAnchorId: string | null
): DecorationSet {
  if (anchors.length === 0) return DecorationSet.empty;

  const blocksById = new Map<string, { node: ProseMirrorNode; pos: number }>();
  const allBlocks: Array<{ node: ProseMirrorNode; pos: number }> = [];

  doc.descendants((node, pos) => {
    if (node.isTextblock) {
      const entry = { node, pos };
      allBlocks.push(entry);
      const bid = node.attrs?.blockId as string | undefined;
      if (bid) blocksById.set(bid, entry);
    }
  });

  const decorations: Decoration[] = [];

  for (const anchor of anchors) {
    let range: { from: number; to: number } | null = null;
    const targetBlock = blocksById.get(anchor.blockId);

    if (targetBlock) {
      range = findPhraseRangeInBlock(targetBlock.node, targetBlock.pos, anchor.phrase);
    }
    if (!range) {
      for (const blk of allBlocks) {
        range = findPhraseRangeInBlock(blk.node, blk.pos, anchor.phrase);
        if (range) break;
      }
    }

    if (range && range.to > range.from) {
      const isActive = activeAnchorId === anchor.id;
      decorations.push(
        Decoration.inline(range.from, range.to, {
          class: [
            'inline-idea-anchor',
            `anchor-kind-${anchor.kind}`,
            isActive ? 'is-anchor-active' : '',
          ]
            .filter(Boolean)
            .join(' '),
          'data-anchor-id': anchor.id,
          'data-anchor-kind': anchor.kind,
        })
      );
    }
  }

  return DecorationSet.create(doc, decorations);
}

/**
 * Non-destructive ProseMirror Decoration extension for `emit_inline_anchor`.
 * Projects hoverable/clickable highlights over specific phrases in the narrative
 * WITHOUT ever mutating the author's prose, undo stack, or clipboard text.
 */
export const InlineAnchorExtension = Extension.create({
  name: 'inlineAnchors',

  addProseMirrorPlugins() {
    return [
      new Plugin<InlineAnchorPluginState>({
        key: inlineAnchorPluginKey,
        state: {
          init() {
            return {
              anchors: [],
              activeAnchorId: null,
              decorations: DecorationSet.empty,
            };
          },
          apply(tr, prev, _oldState, newState) {
            const meta = tr.getMeta(inlineAnchorPluginKey) as InlineAnchorMeta | undefined;
            const nextAnchors = meta?.anchors !== undefined ? meta.anchors : prev.anchors;
            const nextActiveId =
              meta?.activeAnchorId !== undefined ? meta.activeAnchorId : prev.activeAnchorId;

            if (meta !== undefined || tr.docChanged) {
              return {
                anchors: nextAnchors,
                activeAnchorId: nextActiveId,
                decorations: buildDecorations(newState.doc, nextAnchors, nextActiveId),
              };
            }
            return prev;
          },
        },
        props: {
          decorations(state) {
            return inlineAnchorPluginKey.getState(state)?.decorations ?? DecorationSet.empty;
          },
        },
      }),
    ];
  },
});
