<img src="assets/icon.svg" width="64" height="64" alt="">

# Idea Processor

A faithful word-processor + visual-marginalia workspace for product managers, engineers, and UX designers drafting feature narratives before committing to costly implementation.

**Live Sample:** [https://afloresescarcega.github.io/idea-processor/](https://afloresescarcega.github.io/idea-processor/)

## Screenshots

### Faithful Narrative Canvas, Inline Voice Blobs & Premise Pushback
Write freely in a calm editorial canvas while background lenses surface candid premise challenges, simulated *"What if…"* breakdowns, left-margin tension arcs, and clickable deepening questions—without ever rewriting your prose.

![Idea Processor workspace overview](assets/screenshots/workspace-overview.png)

### Non-Destructive Inline Phrase Popovers & Rough API Contracts
Hover or click underlined phrases (`ProseMirror Decoration.inline`) to inspect risks, current frontend usage, or contract touchpoints right over the text—paired with rough HTTP/event/FE-state contracts and a tiered SVG data-flow sketch.

![Inline phrase popover and rough API contracts](assets/screenshots/inline-popover-contracts.png)

### Epic & Jira Ticket Breakdown with Dependency Flow
Automatically slice the narrative into sequenced tickets with owner area badges (`FE`, `BE`, `Infra`, `UX`) and an interactive phase dependency flow.

![Epic and ticket dependency flow](assets/screenshots/epic-dependency-flow.png)

### Grounded Codebase & System Context Drawer
Attach a lightweight snapshot of existing frontend hooks, components, backend APIs, and data models so both the zero-key local analyzer and BYO-LLM providers ground *"what is already there"* vs. *"what needs to change"*.

![Codebase and System Context drawer](assets/screenshots/system-context-drawer.png)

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
