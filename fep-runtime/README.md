# FEP Runtime

A small, testable TypeScript reference implementation of the FEP/1 operating contract.

## Status

**Scaffold only — not production-ready and not connected to ChatGPT's internal runtime.** The library validates task manifests, classifies task complexity, and enforces explicit state-transition guards in its own process. It cannot force a hosted model to use a particular reasoning budget or override platform policy.

## Requirements

- Node.js 20+
- npm

## Run

```sh
npm install
npm test
npm run typecheck
```

## Layout

- `AGENTS.md`: coding-agent operating instructions for this project.
- `src/fep.ts`: task schema, classifier, and guarded state machine.
- `tests/fep.test.ts`: deterministic regression tests.
- `FEP_RUNTIME_SPEC.md`: scope, invariants, evidence model, and roadmap.

## Safety boundary

This project is initially read-only with respect to external systems. It does not contain credentials, call Notion/GitHub APIs, deploy services, or mutate user data. Integrations require separate adapters, explicit scopes, and tests.

## Acceptance

The scaffold is accepted only when dependency installation, type checking, and the complete test suite pass in a real Node.js environment. No test execution is claimed by this commit.
