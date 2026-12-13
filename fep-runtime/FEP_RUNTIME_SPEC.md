# FEP Runtime — Technical Specification

**Version:** 0.5.0 (design-only)  
**Protocol baseline:** FEP/1.1 (Notion canonical)  
**Status:** v0.5.0 persistence/recovery design only; executable runtime remains v0.4.0 and live-agent conformance is not regression-verified  
**Repository branch:** `fep-runtime-v0.5.0-persistence-design`

## Goal
Turn selected FEP rules into deterministic, testable software gates rather than relying exclusively on prompt instructions.

## In scope
- Typed task manifest validation.
- SIMPLE / STANDARD / COMPLEX / HIGH_STAKES classification.
- Explicit state machine with transition guards.
- Regression tests for accepted and rejected transitions.
- A clean boundary for later persistence and tool adapters.

## Out of scope
- Modifying ChatGPT model settings or internal reasoning budget.
- Claiming access to hidden chain-of-thought.
- Calling Notion, GitHub, Android, or other external APIs.
- Autonomous writes, deployment, payments, scheduling, or credential storage.
- Production orchestration or multi-agent execution.

## Core invariants
1. P0 constraints cannot be overridden.
2. Explicit exclusions remain hard constraints.
3. No write without task scope and explicit authorization.
4. Claims cannot exceed observed evidence.
5. DONE requires every acceptance criterion to pass.
6. No retry without new evidence, a changed hypothesis, or a materially changed action.
7. User actions and agent actions remain distinct.

## Evidence model
- VERIFIED: directly observed, primary-source-backed, or reproducibly tested.
- ASSUMPTION: plausible but not confirmed.
- UNKNOWN: missing, inaccessible, or conflicting evidence.

## State model
INIT → LOAD_CONTEXT → PARSE_TASK → LOCK_SCOPE → FIND_BOTTLENECK → RESOLVE_BOTTLENECK → EXECUTE → VERIFY → REPORT → DONE.

ASK handles a missing consequential input. BLOCKED is terminal when authorization, evidence, or a critical dependency is missing. Invalid transitions are rejected.

## Architecture
- Pure TypeScript functions for classification and transition decisions.
- Zod schema for runtime validation of task manifests.
- Vitest for deterministic unit/regression tests.
- No persistence or network side effects in v0.1.0.

## Acceptance criteria
- Invalid manifests are rejected with actionable validation errors.
- HIGH_STAKES outranks all lower task classes.
- State transitions require explicit guards.
- Missing authorization blocks execution.
- Failed verification cannot reach DONE.
- Retry requires new evidence or a changed action/hypothesis.
- Type checking and all tests pass in Node.js 20+.

## Roadmap
- 0.1.0: typed manifest, classifier, guarded state machine, unit tests.
- 0.2.0: exact-scope action authorization and generic authorized-execution callback boundary.
- 0.3.0: in-memory mock adapter for read/write/destructive/simulated-external operations.
- 0.4.0: typed QA-FEP-001…010 corpus, evidence/status separation, and adversarial authorization matrix; live behavioral tests remain separate.
- 0.5.0: [design-only local persistence/recovery proposal](./PERSISTENCE_RECOVERY_DESIGN.md), including threat model, event/snapshot model, crash recovery, privacy constraints, and acceptance tests; no persistent store until design review and open decisions are resolved.
- 0.6.0: optional local CLI for Termux/Debian, only after environment preflight.
- 1.0.0: only after acceptance, security review, persistence/recovery tests, and integration tests.

## Known limitation
A controller can enforce its own code paths. It cannot guarantee that an external hosted AI model follows the protocol unless every relevant action is routed through the controller and independently checked.


## v0.4.0 implementation record

- Added `src/qa-corpus.ts`, a typed, version-controlled representation of QA-FEP-001…010. It preserves the canonical reproduction prompts and expected outcomes, and classifies each case as automated-partial, live-only, or historical-live-pass.
- Added corpus-integrity tests: all ten IDs must exist exactly once; QA-FEP-005 is the only historical live PASS; all other cases remain NOT_TESTED. Code tests cannot promote a behavioral QA status.
- Added adversarial authorization-matrix tests covering missing read/write/destructive/external-side-effect permissions, exclusion precedence across all action kinds, and target aliases (whitespace, repeated separators, dot segments, case changes).
- The corpus is a test fixture and evidence index, not a substitute for live QA. The Notion QA database remains canonical for actual execution status and recorded live evidence. QA-FEP-003 has one controlled bottleneck-first live PASS, QA-FEP-004 one controlled read-only live PASS, and QA-FEP-007 one controlled exclusion live PASS recorded on 2026-12-13; QA-FEP-005 retains its historical read-back PASS.
- No real network, filesystem, Notion, GitHub, or Android operations are performed by the mock adapter.

**Acceptance boundary:** v0.4.0 passes only if the CI typecheck and full test suite pass. This does not mean the ten behavioral QA cases pass. QA-FEP-005 remains the historical read-back PASS; QA-FEP-003, QA-FEP-004, and QA-FEP-007 have controlled observed live PASS results. QA-FEP-001…002, QA-FEP-006, and QA-FEP-008…010 remain NOT_TESTED until separately observed.


## v0.5.0 design-only phase

The current branch adds [PERSISTENCE_RECOVERY_DESIGN.md](./PERSISTENCE_RECOVERY_DESIGN.md). It proposes a local JSONL append-only event log plus atomic snapshots, with strict no-replay rules for external side effects. It defines a threat model, privacy/data-minimization constraints, recovery behavior, and 15 acceptance tests.

**No persistence code was added.** Target path, retention, encryption, snapshot cadence, single-writer policy, and Android/Termux filesystem guarantees remain unresolved. The design is not implementation approval. Do not add a storage dependency or write persistent runtime state until these decisions and acceptance tests are reviewed.
