import type { Editor } from '@tiptap/react';
import type { BlockKind, DocumentBlock, DocumentSnapshot, VoiceBlobRef } from '../harness/types';

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export function extractSnapshot(editor: Editor, title: string): DocumentSnapshot {
  const blocks: DocumentBlock[] = [];
  let totalWords = 0;

  editor.state.doc.forEach((node) => {
    const typeName = node.type.name;
    let kind: BlockKind = 'paragraph';
    let level: number | undefined;

    if (typeName === 'heading') {
      kind = 'heading';
      level = Number(node.attrs.level ?? 1);
    } else if (typeName === 'blockquote') {
      kind = 'blockquote';
    } else if (typeName === 'bulletList' || typeName === 'orderedList') {
      node.forEach((listItem) => {
        const text = listItem.textContent.trim();
        const wc = countWords(text);
        totalWords += wc;
        const blobs: VoiceBlobRef[] = [];
        listItem.descendants((child) => {
          if (child.type.name === 'voiceBlob') {
            blobs.push({
              id: String(child.attrs.id),
              transcript: String(child.attrs.transcript ?? ''),
              durationSec: Number(child.attrs.durationSec ?? 0),
              createdAt: Number(child.attrs.createdAt ?? Date.now()),
              status: (child.attrs.status as VoiceBlobRef['status']) ?? 'raw',
            });
          }
        });
        blocks.push({
          id: String(listItem.attrs.blockId ?? `b_li_${blocks.length + 1}`),
          index: blocks.length,
          type: 'listItem',
          text,
          wordCount: wc,
          voiceBlobs: blobs.length ? blobs : undefined,
        });
      });
      return;
    }

    const voiceBlobs: VoiceBlobRef[] = [];
    node.descendants((child) => {
      if (child.type.name === 'voiceBlob') {
        voiceBlobs.push({
          id: String(child.attrs.id),
          transcript: String(child.attrs.transcript ?? ''),
          durationSec: Number(child.attrs.durationSec ?? 0),
          createdAt: Number(child.attrs.createdAt ?? Date.now()),
          status: (child.attrs.status as VoiceBlobRef['status']) ?? 'raw',
        });
      }
    });

    const text = node.textContent.trim();
    const wc = countWords(text);
    totalWords += wc;

    blocks.push({
      id: String(node.attrs.blockId ?? `b_${blocks.length + 1}`),
      index: blocks.length,
      type: kind,
      level,
      text,
      wordCount: wc,
      voiceBlobs: voiceBlobs.length ? voiceBlobs : undefined,
    });
  });

  let activeBlockId: string | null = null;
  const { $from } = editor.state.selection;
  for (let depth = $from.depth; depth >= 1; depth--) {
    const ancestor = $from.node(depth);
    if (ancestor.attrs?.blockId) {
      activeBlockId = String(ancestor.attrs.blockId);
      break;
    }
  }

  return {
    docId: 'idea-doc-1',
    title,
    blocks,
    activeBlockId,
    wordCount: totalWords,
    updatedAt: Date.now(),
  };
}
