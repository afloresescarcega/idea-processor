import { Extension } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';

const TARGET_TYPES = new Set(['paragraph', 'heading', 'blockquote', 'listItem']);

let blockCounter = 0;
function nextBlockId(): string {
  blockCounter += 1;
  return `b_${blockCounter}`;
}

/**
 * Assigns and preserves a stable `blockId` (`data-block-id`) on every text block
 * so margin cards, left-spine markers, and inline phrase decorations can anchor
 * cleanly without ever mutating the author's prose.
 */
export const BlockIdExtension = Extension.create({
  name: 'blockId',

  addGlobalAttributes() {
    return [
      {
        types: ['paragraph', 'heading', 'blockquote', 'listItem'],
        attributes: {
          blockId: {
            default: null,
            parseHTML: (element) => element.getAttribute('data-block-id'),
            renderHTML: (attributes) => {
              if (!attributes.blockId) return {};
              return { 'data-block-id': attributes.blockId };
            },
          },
        },
      },
    ];
  },

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey('blockIdAssigner'),
        appendTransaction(_transactions, _oldState, newState) {
          const seen = new Set<string>();
          let tr = newState.tr;
          let modified = false;

          newState.doc.descendants((node, pos) => {
            if (!TARGET_TYPES.has(node.type.name)) return;
            const currentId = node.attrs.blockId as string | null;
            if (!currentId || seen.has(currentId)) {
              let fresh = nextBlockId();
              while (seen.has(fresh)) {
                fresh = nextBlockId();
              }
              seen.add(fresh);
              tr = tr.setNodeMarkup(pos, undefined, {
                ...node.attrs,
                blockId: fresh,
              });
              modified = true;
            } else {
              seen.add(currentId);
              const match = /^b_(\d+)$/.exec(currentId);
              if (match) {
                const n = Number(match[1]);
                if (n > blockCounter) blockCounter = n;
              }
            }
          });

          return modified ? tr : null;
        },
      }),
    ];
  },
});
