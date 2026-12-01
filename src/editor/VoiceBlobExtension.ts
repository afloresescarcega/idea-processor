import { Node, mergeAttributes } from '@tiptap/core';
import { ReactNodeViewRenderer } from '@tiptap/react';
import { VoiceBlobNodeView } from './VoiceBlobNodeView';

export interface VoiceBlobAttrs {
  id: string;
  transcript: string;
  durationSec: number;
  status: 'recording' | 'raw' | 'refined';
  createdAt: number;
}

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    voiceBlob: {
      insertVoiceBlob: (attrs: Partial<VoiceBlobAttrs> & { id: string }) => ReturnType;
      updateVoiceBlob: (id: string, attrs: Partial<VoiceBlobAttrs>) => ReturnType;
      replaceVoiceBlobWithText: (id: string, text: string) => ReturnType;
      deleteVoiceBlob: (id: string) => ReturnType;
    };
  }
}

export const VoiceBlobExtension = Node.create({
  name: 'voiceBlob',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,

  addOptions() {
    return {
      onSelectBlob: (_id: string) => {},
      activeBlobId: null as string | null,
    };
  },

  addAttributes() {
    return {
      id: { default: '' },
      transcript: { default: '' },
      durationSec: { default: 0 },
      status: { default: 'raw' },
      createdAt: { default: () => Date.now() },
    };
  },

  parseHTML() {
    return [{ tag: 'span[data-voice-blob]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['span', mergeAttributes(HTMLAttributes, { 'data-voice-blob': 'true' })];
  },

  addNodeView() {
    return ReactNodeViewRenderer(VoiceBlobNodeView);
  },

  addCommands() {
    return {
      insertVoiceBlob:
        (attrs) =>
        ({ commands }) => {
          return commands.insertContent({
            type: this.name,
            attrs: {
              transcript: '',
              durationSec: 0,
              status: 'recording',
              createdAt: Date.now(),
              ...attrs,
            },
          });
        },

      updateVoiceBlob:
        (id, attrs) =>
        ({ state, dispatch }) => {
          let found = false;
          const tr = state.tr;
          state.doc.descendants((node, pos) => {
            if (node.type.name === this.name && node.attrs.id === id) {
              tr.setNodeMarkup(pos, undefined, { ...node.attrs, ...attrs });
              found = true;
            }
          });
          if (found && dispatch) {
            dispatch(tr);
          }
          return found;
        },

      replaceVoiceBlobWithText:
        (id, text) =>
        ({ state, dispatch }) => {
          let found = false;
          const tr = state.tr;
          state.doc.descendants((node, pos) => {
            if (!found && node.type.name === this.name && node.attrs.id === id) {
              tr.replaceWith(pos, pos + node.nodeSize, state.schema.text(text));
              found = true;
            }
          });
          if (found && dispatch) {
            dispatch(tr);
          }
          return found;
        },

      deleteVoiceBlob:
        (id) =>
        ({ state, dispatch }) => {
          let found = false;
          const tr = state.tr;
          state.doc.descendants((node, pos) => {
            if (!found && node.type.name === this.name && node.attrs.id === id) {
              tr.delete(pos, pos + node.nodeSize);
              found = true;
            }
          });
          if (found && dispatch) {
            dispatch(tr);
          }
          return found;
        },
    };
  },
});
