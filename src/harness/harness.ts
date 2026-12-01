import type {
  AugmentationItem,
  AugmentationSource,
  DocumentSnapshot,
  HarnessPlugin,
  HarnessState,
  LensKind,
  McpToolCall,
  McpToolDefinition,
  McpToolResult,
  SystemContext,
  ToolLogEntry,
} from './types';

type Listener = (state: HarnessState) => void;

export interface JsonRpcRequest {
  jsonrpc: '2.0';
  id: string | number;
  method: 'tools/list' | 'tools/call' | 'resources/list' | 'resources/read';
  params?: Record<string, unknown>;
}

export interface JsonRpcResponse {
  jsonrpc: '2.0';
  id: string | number;
  result?: unknown;
  error?: { code: number; message: string };
}

/**
 * Minimal MCP-compatible Editor Harness for Idea Processor.
 *
 * Any LLM (via native tool calling), local analyzer, or external MCP client
 * interacts with the word processor through two primitives:
 *   - listTools()
 *   - callTool({ name, arguments })
 *
 * Tools NEVER mutate the author's prose—they only project structured visual
 * marginalia and non-destructive ProseMirror inline decorations.
 */
export class EditorHarness {
  private plugins = new Map<string, HarnessPlugin>();
  private augmentations: AugmentationItem[] = [];
  private toolLog: ToolLogEntry[] = [];
  private listeners = new Set<Listener>();
  private snapshot: DocumentSnapshot = {
    docId: 'idea-doc-default',
    title: 'Untitled Feature Narrative',
    blocks: [],
    activeBlockId: null,
    wordCount: 0,
    updatedAt: Date.now(),
  };
  private systemContext: SystemContext | null = null;
  private seq = 0;

  registerTool(plugin: HarnessPlugin): void {
    this.plugins.set(plugin.definition.name, plugin);
    this.emit();
  }

  unregisterTool(name: string): void {
    this.plugins.delete(name);
    this.augmentations = this.augmentations.filter((item) => item.toolName !== name);
    this.emit();
  }

  setSnapshot(snapshot: DocumentSnapshot): void {
    this.snapshot = snapshot;
  }

  getSnapshot(): DocumentSnapshot {
    return this.snapshot;
  }

  setSystemContext(context: SystemContext | null): void {
    this.systemContext = context;
  }

  getSystemContext(): SystemContext | null {
    return this.systemContext;
  }

  listTools(filterLenses?: LensKind[]): McpToolDefinition[] {
    const all = Array.from(this.plugins.values()).map((p) => p.definition);
    if (!filterLenses || filterLenses.length === 0) return all;
    return all.filter((t) => filterLenses.includes(t.lens));
  }

  callTool(call: McpToolCall): McpToolResult {
    const plugin = this.plugins.get(call.name);
    const source: AugmentationSource = call.source ?? 'mcp-external';

    if (!plugin) {
      const res: McpToolResult = {
        ok: false,
        message: `Unknown tool: ${call.name}`,
        error: `Tool "${call.name}" is not registered in the harness.`,
      };
      this.recordLog(call, res);
      return res;
    }

    const required = plugin.definition.inputSchema.required ?? [];
    for (const field of required) {
      if (call.arguments[field] === undefined || call.arguments[field] === null) {
        const res: McpToolResult = {
          ok: false,
          message: `Missing required field "${field}" for ${call.name}`,
          error: `Validation failed: "${field}" is required.`,
        };
        this.recordLog(call, res);
        return res;
      }
    }

    try {
      const outcome = plugin.execute(call.arguments, {
        snapshot: this.snapshot,
        systemContext: this.systemContext,
        source,
        makeId: (prefix: string) => `${prefix}_${++this.seq}_${Date.now().toString(36)}`,
      });

      if (outcome.replaceTool) {
        this.augmentations = this.augmentations.filter((a) => a.toolName !== call.name);
      }

      this.augmentations = [...this.augmentations, ...outcome.items];

      const res: McpToolResult = {
        ok: true,
        itemIds: outcome.items.map((i) => i.id),
        message: outcome.message ?? `Applied ${outcome.items.length} item(s) via ${call.name}`,
      };
      this.recordLog(call, res);
      this.emit();
      return res;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const res: McpToolResult = {
        ok: false,
        message: `Tool "${call.name}" threw an error`,
        error: message,
      };
      this.recordLog(call, res);
      this.emit();
      return res;
    }
  }

  callToolsBatch(calls: McpToolCall[], options?: { clearLenses?: LensKind[] }): McpToolResult[] {
    if (options?.clearLenses && options.clearLenses.length > 0) {
      const clearSet = new Set(options.clearLenses);
      this.augmentations = this.augmentations.filter((a) => !clearSet.has(a.lens));
    }
    const results = calls.map((c) => this.callTool(c));
    this.emit();
    return results;
  }

  dismissAugmentation(id: string): void {
    this.augmentations = this.augmentations.filter((a) => a.id !== id);
    this.emit();
  }

  clearLens(lens: LensKind): void {
    this.augmentations = this.augmentations.filter((a) => a.lens !== lens);
    this.emit();
  }

  clearAll(): void {
    this.augmentations = [];
    this.emit();
  }

  /**
   * MCP JSON-RPC 2.0 handler so external MCP clients or browser DevTools
   * can read both the live document and system context and emit margin lenses.
   */
  handleJsonRpc(req: JsonRpcRequest): JsonRpcResponse {
    switch (req.method) {
      case 'tools/list':
        return {
          jsonrpc: '2.0',
          id: req.id,
          result: {
            tools: this.listTools().map((t) => ({
              name: t.name,
              description: t.description,
              inputSchema: t.inputSchema,
            })),
          },
        };

      case 'tools/call': {
        const name = String(req.params?.name ?? '');
        const args = (req.params?.arguments ?? {}) as Record<string, unknown>;
        const result = this.callTool({ name, arguments: args, source: 'mcp-external' });
        return {
          jsonrpc: '2.0',
          id: req.id,
          result: {
            content: [{ type: 'text', text: JSON.stringify(result) }],
            isError: !result.ok,
          },
        };
      }

      case 'resources/list': {
        const resources = [
          {
            uri: 'document://current',
            name: this.snapshot.title,
            mimeType: 'application/json',
          },
        ];
        if (this.systemContext) {
          resources.push({
            uri: 'context://system',
            name: `${this.systemContext.repoName || 'Codebase'} System Context`,
            mimeType: 'application/json',
          });
        }
        return {
          jsonrpc: '2.0',
          id: req.id,
          result: { resources },
        };
      }

      case 'resources/read': {
        const uri = String(req.params?.uri ?? 'document://current');
        if (uri === 'context://system') {
          return {
            jsonrpc: '2.0',
            id: req.id,
            result: {
              contents: [
                {
                  uri: 'context://system',
                  mimeType: 'application/json',
                  text: JSON.stringify(this.systemContext, null, 2),
                },
              ],
            },
          };
        }
        return {
          jsonrpc: '2.0',
          id: req.id,
          result: {
            contents: [
              {
                uri: 'document://current',
                mimeType: 'application/json',
                text: JSON.stringify(this.snapshot, null, 2),
              },
            ],
          },
        };
      }

      default:
        return {
          jsonrpc: '2.0',
          id: req.id,
          error: { code: -32601, message: `Method not found: ${String(req.method)}` },
        };
    }
  }

  getState(): HarnessState {
    return {
      augmentations: this.augmentations,
      toolLog: this.toolLog,
      registeredTools: this.listTools(),
    };
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private recordLog(call: McpToolCall, result: McpToolResult): void {
    const entry: ToolLogEntry = {
      id: `log_${++this.seq}`,
      timestamp: Date.now(),
      call,
      result,
    };
    this.toolLog = [entry, ...this.toolLog].slice(0, 80);
  }

  private emit(): void {
    const state = this.getState();
    this.listeners.forEach((l) => l(state));
  }
}
