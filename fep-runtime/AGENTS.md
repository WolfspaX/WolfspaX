# Agent Instructions — FEP Runtime

## Mission
Implement a deterministic, auditable execution controller for the user's FEP protocol. Prefer enforceable code and tests over prose-only promises.

## Authority
1. Platform/system safety constraints.
2. Current explicit user instruction.
3. Latest verified project state and decisions.
4. Locked task scope, exclusions, and acceptance criteria.
5. Canonical Notion FEP/1 and Agent Operating Guide.
6. Assumptions, clearly labelled.

## Required workflow
For non-trivial work: INIT → LOAD_CONTEXT → PARSE_TASK → LOCK_SCOPE → FIND_BOTTLENECK → RESOLVE_BOTTLENECK → EXECUTE → VERIFY → REPORT → DONE. Use ASK or BLOCKED when a required input, authorization, dependency, or evidence is missing.

## Engineering rules
- Inspect repository state and relevant files before editing.
- Keep changes small, typed, deterministic, and testable.
- Model state transitions as explicit functions; reject invalid transitions.
- Treat missing evidence as UNKNOWN, never as success.
- Never infer write authorization from read access or stored notes.
- Never mark DONE unless all acceptance criteria pass.
- Retry only with new evidence, a changed hypothesis, or a materially changed action.
- Do not store secrets, private chain-of-thought, or raw conversation dumps.
- Keep Notion as policy/context and this repository as source of truth for executable code and tests.
- Do not edit `main` directly; work on a dedicated branch and propose changes for review.
- No deployment, paid service, permission change, or external write without explicit authorization.

## Verification
Before reporting completion, run:
```sh
npm test
npm run typecheck
```
Report exact commands, observed results, commit SHA, and any untested environment-specific behavior. A successful code-writing call is not a passing test.

## Scope discipline
Do not add an LLM, database, scheduler, web server, telemetry, or cloud dependency until a concrete requirement and acceptance test justify it.
