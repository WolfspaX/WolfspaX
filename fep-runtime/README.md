# FEP Runtime

A small, testable TypeScript reference implementation of the FEP/1 operating contract.

## Status

**v0.5.0 design-only phase — local persistence/recovery proposal atop the v0.4.0 runtime; runtime package remains 0.4.0.** No persistence code has been implemented. The project is not production-ready and is not connected to ChatGPT's internal runtime. The library validates task manifests, classifies task complexity, enforces explicit state-transition and action-authorization guards, and provides an in-memory-only mock adapter. It also maintains a typed copy of QA-FEP-001…010 so code coverage cannot be confused with observed live-agent behavior.

## Requirements

- Node.js 20+
- npm

## Run

```sh
npm ci
npm test
npm run typecheck
```

## Layout

- `AGENTS.md`: coding-agent operating instructions.
- `src/fep.ts`: task schema, classifier, authorization gates, and guarded state machine.
- `src/mock-adapter.ts`: in-memory adapter; no real external I/O.
- `src/qa-corpus.ts`: typed QA-FEP-001…010 corpus and evidence classification.
- `tests/fep.test.ts`: deterministic core regression tests.
- `tests/mock-adapter.test.ts`: mock adapter authorization tests.
- `tests/qa-corpus.test.ts`: QA corpus integrity and adversarial policy matrix.
- `FEP_RUNTIME_SPEC.md`: scope, invariants, evidence model, and roadmap.
- `PERSISTENCE_RECOVERY_DESIGN.md`: design-only local JSONL/snapshot persistence and recovery proposal; not approved for implementation.

## QA evidence rule

Unit/integration tests may prove runtime behavior only. They do not prove that a hosted assistant followed the protocol in a live conversation. QA-FEP-005 is the historical read-back PASS; QA-FEP-003 has a controlled bottleneck-first PASS, QA-FEP-004 a controlled read-only PASS, and QA-FEP-007 a controlled exclusion PASS. The remaining six cases stay NOT_TESTED until their live scenarios are executed and documented. Never promote a case to PASS solely because its related code test passes.

## Safety boundary

This project contains no credentials and performs no real Notion/GitHub/Android I/O. The mock adapter is in-memory only. Real integrations require dedicated adapters, explicit scopes, independent tests, and separate authorization. The runtime cannot change ChatGPT's internal model settings, hidden reasoning budget, or platform policies.

## Acceptance

Acceptance requires successful dependency installation, type checking, and the complete test suite in Node.js 20+. This version adds regression-corpus integrity checks and adversarial authorization matrices; it does not claim production readiness or live-agent conformance.
