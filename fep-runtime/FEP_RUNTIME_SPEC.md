# FEP Runtime — Technical Specification

**Version:** 0.1.0  
**Protocol baseline:** FEP/1.1 (Notion canonical)  
**Status:** implementation scaffold; not regression-verified  
**Repository branch:** `fep-runtime-v0.1.0`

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
- 0.2.0: append-only execution event log and session persistence design.
- 0.3.0: policy adapter interface and mock tool authorization.
- 0.4.0: adversarial/regression test corpus based on the 10 Notion QA cases.
- 0.5.0: optional local CLI for Termux/Debian, only after environment preflight.
- 1.0.0: only after acceptance, security review, persistence/recovery tests, and integration tests.

## Known limitation
A controller can enforce its own code paths. It cannot guarantee that an external hosted AI model follows the protocol unless every relevant action is routed through the controller and independently checked.
