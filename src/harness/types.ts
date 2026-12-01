export type BlockKind = 'heading' | 'paragraph' | 'blockquote' | 'listItem';

export interface VoiceBlobRef {
  id: string;
  transcript: string;
  durationSec: number;
  createdAt: number;
  status: 'recording' | 'raw' | 'refined';
}

export interface DocumentBlock {
  id: string;
  index: number;
  type: BlockKind;
  level?: number;
  text: string;
  wordCount: number;
  voiceBlobs?: VoiceBlobRef[];
}

export interface DocumentSnapshot {
  docId: string;
  title: string;
  blocks: DocumentBlock[];
  activeBlockId: string | null;
  wordCount: number;
  updatedAt: number;
}

/**
 * Lightweight codebase / system context attached alongside the narrative draft.
 * Passed to both the local zero-key engine and BYO-LLM providers so margin lenses
 * can ground "what is already there" vs. "what needs to change".
 */
export interface SystemContext {
  repoName: string;
  summary: string;
  frontendUsage: string;
  backendApis: string;
  dataModels: string;
  rawNotes?: string;
  updatedAt: number;
}

/**
 * The five visual surfaces any augmentation tool can target.
 * Extending the 4 original surfaces with `inline-anchor` (ProseMirror decorations)
 * so agents can attach hover/click details to exact phrases without ever mutating text.
 */
export type SurfaceKind =
  | 'margin-thread'
  | 'margin-canvas'
  | 'margin-anchor'
  | 'page-backdrop'
  | 'inline-anchor';

export type LensKind =
  | 'delta'
  | 'migration'
  | 'pushback'
  | 'architecture'
  | 'tickets'
  | 'anchors';

export type OwnerArea = 'FE' | 'BE' | 'Infra' | 'UX';

export type AugmentationSource = 'llm' | 'local' | 'mcp-external';

export interface BaseAugmentation {
  id: string;
  toolName: string;
  surface: SurfaceKind;
  lens: LensKind;
  source: AugmentationSource;
  createdAt: number;
}

export interface ExistingSystemItem {
  area: OwnerArea;
  name: string;
  detail: string;
  ref?: string;
}

export interface DeltaChangeItem {
  area: OwnerArea;
  name: string;
  changeType: 'add' | 'modify' | 'deprecate';
  detail: string;
  blockId?: string;
}

export interface SystemDeltaAugmentation extends BaseAugmentation {
  surface: 'margin-canvas';
  lens: 'delta';
  title: string;
  summary: string;
  blockIds: string[];
  alreadyThere: ExistingSystemItem[];
  needsToChange: DeltaChangeItem[];
}

export interface MigrationStep {
  phase: number;
  label: string;
  kind: 'schema' | 'dual-write' | 'backfill' | 'cutover' | 'flag' | 'cleanup';
  owner: OwnerArea;
  detail: string;
  rollbackSafe: boolean;
  blockId?: string;
}

export interface MigrationPlanAugmentation extends BaseAugmentation {
  surface: 'margin-canvas';
  lens: 'migration';
  title: string;
  strategy: string;
  steps: MigrationStep[];
}

export interface PushbackHypothetical {
  premise: string;
  breaksOrChanges: string[];
}

export interface PushbackAugmentation extends BaseAugmentation {
  surface: 'margin-anchor';
  lens: 'pushback';
  blockId: string;
  relatedBlockId?: string;
  severity: 'question' | 'tradeoff' | 'risk';
  category: string;
  title: string;
  challenge: string;
  hypothetical?: PushbackHypothetical;
  questions?: string[];
}

export interface ContractShape {
  kind: 'http' | 'event' | 'fe-state';
  name: string;
  status: 'new' | 'modified';
  requestOrInput?: string;
  responseOrOutput?: string;
  feTouchpoint?: string;
  blockId?: string;
}

export interface ArchitectureNode {
  id: string;
  label: string;
  layer: 'fe' | 'api' | 'service' | 'data';
  isChanged?: boolean;
}

export interface ArchitectureEdge {
  from: string;
  to: string;
  label: string;
  isNew?: boolean;
}

export interface ArchitectureContractAugmentation extends BaseAugmentation {
  surface: 'margin-canvas';
  lens: 'architecture';
  title: string;
  summary: string;
  contracts: ContractShape[];
  nodes: ArchitectureNode[];
  edges: ArchitectureEdge[];
}

export interface TicketSlice {
  id: string;
  title: string;
  area: OwnerArea;
  size: 'XS' | 'S' | 'M' | 'L';
  phase: number;
  dependsOn: string[];
  summary: string;
  blockId?: string;
}

export interface WorkBreakdownAugmentation extends BaseAugmentation {
  surface: 'margin-canvas';
  lens: 'tickets';
  epicKey: string;
  epicTitle: string;
  tickets: TicketSlice[];
}

export type InlineAnchorKind =
  | 'existing-fe'
  | 'delta'
  | 'contract'
  | 'pushback'
  | 'migration'
  | 'ticket';

export interface InlineAnchorAugmentation extends BaseAugmentation {
  surface: 'inline-anchor';
  lens: 'anchors';
  blockId: string;
  phrase: string;
  kind: InlineAnchorKind;
  label: string;
  title: string;
  details: string[];
  codeChips?: string[];
  targetLens?: LensKind;
}

export type AugmentationItem =
  | SystemDeltaAugmentation
  | MigrationPlanAugmentation
  | PushbackAugmentation
  | ArchitectureContractAugmentation
  | WorkBreakdownAugmentation
  | InlineAnchorAugmentation;

export interface JsonSchema {
  type: 'object';
  properties: Record<string, unknown>;
  required?: string[];
}

export interface McpToolDefinition {
  name: string;
  title: string;
  description: string;
  surface: SurfaceKind;
  lens: LensKind;
  inputSchema: JsonSchema;
}

export interface McpToolCall {
  id?: string;
  name: string;
  arguments: Record<string, unknown>;
  source?: AugmentationSource;
}

export interface McpToolResult {
  ok: boolean;
  itemIds?: string[];
  message: string;
  error?: string;
}

export interface ToolLogEntry {
  id: string;
  timestamp: number;
  call: McpToolCall;
  result: McpToolResult;
}

export interface HarnessPlugin {
  definition: McpToolDefinition;
  execute: (
    args: Record<string, unknown>,
    ctx: {
      snapshot: DocumentSnapshot;
      systemContext: SystemContext | null;
      source: AugmentationSource;
      makeId: (prefix: string) => string;
    }
  ) => {
    items: AugmentationItem[];
    replaceTool?: boolean;
    message?: string;
  };
}

export interface HarnessState {
  augmentations: AugmentationItem[];
  toolLog: ToolLogEntry[];
  registeredTools: McpToolDefinition[];
}

export type LlmProviderKind = 'local' | 'openai' | 'anthropic' | 'gemini' | 'custom';

export interface LlmConfig {
  provider: LlmProviderKind;
  apiKey: string;
  model: string;
  baseUrl: string;
  enabledLenses: LensKind[];
}
