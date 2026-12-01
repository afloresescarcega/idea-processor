<img src="assets/icon.svg" width="64" height="64" alt="">

# Idea Processor

A faithful word-processor + visual-marginalia workspace for product managers, engineers, and UX designers drafting feature narratives before committing to costly implementation.

## Philosophy

- **Freeform narrative welcome:** Tell the story of what you want to build—including raw inline **Voice Blobs** at the cursor—without forcing everything into a rigid spec template upfront.
- **Faithful prose, candid pushback:** Background lenses **never** rewrite or alter your words. They project structured engineering pushback, system deltas, rollout phases, rough contracts, and ticket slices into the margins—plus non-destructive inline hover/click highlights (`Decoration.inline`) right over specific phrases.
- **Minimal MCP-like Harness:** Both the zero-key local analyzer and BYO-LLM adapters (OpenAI, Anthropic, Google Gemini, Ollama/OpenAI-compatible) communicate strictly through `listTools()`, `callTool()`, and JSON-RPC 2.0 `handleJsonRpc()`.

## Core v1 MCP Tools & Lenses

1. `emit_system_delta` — **Current State vs. Delta** (grounded in the optional **Codebase / System Context** drawer).
2. `emit_migration_plan` — **Phased Migration Path** (expand → backfill/dual-write → cutover → cleanup with rollback safety).
3. `emit_pushback` — **Premise Pushback & Hypotheticals** (*"what breaks if we ship this?"* + clickable deepening questions).
4. `emit_architecture_contract` — **Rough API Contracts & Architecture Sketch** (HTTP, events, FE state + SVG data-flow sketch).
5. `emit_work_breakdown` — **Epic & Jira Ticket Breakdown** (FE/BE/Infra/UX owner badges + SVG dependency flow).
6. `emit_inline_anchor` — **Inline Hover/Click Highlights** (non-destructive ProseMirror decorations linking phrases to margin lenses).

## Run Locally

```bash
npm install
npm run dev
```

## Test & Build

```bash
npm test
npm run build
```
