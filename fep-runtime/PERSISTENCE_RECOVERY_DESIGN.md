# FEP Runtime v0.5.0 — Persistence and Recovery Design

**Status:** DESIGN ONLY — not approved for implementation  
**Baseline:** FEP Runtime v0.4.0  
**Design decision candidate:** local append-only JSONL event log plus atomic snapshots  
**External I/O:** none; this document specifies a future local-only subsystem

## 1. Objective

Provide a recoverable, auditable record of FEP runtime state transitions and tool-action outcomes so a process restart does not silently lose the active task state or misreport an incomplete operation.

The persistence layer must preserve the existing evidence and authorization boundaries. It must not turn a recorded intent into permission to execute an action.

## 2. Scope and hard exclusions

### In scope for a first implementation
- One local runtime process and one active writer.
- Versioned structured event records.
- Append-only event history.
- Periodic state snapshots.
- Deterministic recovery by replaying validated events.
- Explicit handling of partial writes, corruption, and uncertain action outcomes.

### Excluded
- Cloud-hosted databases, remote synchronization, or network storage.
- Distributed or multi-process concurrent writers.
- Credential, token, or secret storage.
- Raw conversation dumps, hidden chain-of-thought, or unrestricted prompt transcripts.
- Automatic replay of external side effects after restart.
- Automatic deletion/retention expiry before a policy is approved.
- A production adapter or background service.

## 3. Candidate architecture

### 3.1 Event log

A local UTF-8 JSON Lines file stores one validated event per complete line. Events are append-only; corrections are represented by a later event, never by rewriting prior history.

Minimum event envelope:

```ts
type FepEvent = {
  schemaVersion: 1;
  eventId: string;
  sequence: number;
  sessionId: string;
  occurredAt: string; // UTC ISO-8601
  eventType:
    | "session.started"
    | "task.locked"
    | "state.transitioned"
    | "action.requested"
    | "action.allowed"
    | "action.denied"
    | "action.completed"
    | "action.failed"
    | "verification.recorded"
    | "session.blocked"
    | "session.completed";
  taskId?: string;
  fromState?: string;
  toState?: string;
  actionKind?: "read" | "write" | "destructive" | "externalSideEffect";
  targetRef?: string; // minimized reference, not a credential or payload dump
  outcome?: "success" | "denied" | "failed" | "unknown";
  evidenceRefs?: string[];
  previousEventHash?: string;
  eventHash?: string;
};
```

The hash chain is intended to detect accidental corruption or unexpected edits when validated against a trusted snapshot anchor. It is not authentication and does not protect against an attacker who can rewrite both the log and all snapshots.

### 3.2 Snapshot

A snapshot stores the minimum state required to resume deterministic processing:
- schema version;
- session ID;
- last fully applied event sequence;
- last applied event hash;
- current FEP state;
- locked task-manifest reference or minimized manifest;
- unresolved dependencies and unknowns;
- pending action identifiers and their observed outcomes;
- snapshot creation time.

Snapshot writes use a temporary file in the same directory, flush file contents, and rename atomically where the filesystem supports it. Directory fsync and rename guarantees must be verified on the target Android/Termux filesystem before relying on them.

### 3.3 Recovery algorithm

1. Acquire the single-writer lock; if ownership is uncertain, stop in BLOCKED.
2. Load the newest valid snapshot; reject unsupported schema versions.
3. Read complete event lines in sequence order.
4. Validate JSON shape, schema version, session ID, monotonic sequence, and event-hash linkage.
5. Replay only events after the snapshot's last applied sequence.
6. If the final line is incomplete, preserve it as a recoverable tail and do not treat it as a complete event.
7. If corruption, a sequence gap, or hash mismatch occurs before the final tail, stop in BLOCKED and preserve the original files for inspection.
8. Reconcile any action whose outcome is not conclusively recorded. Never replay a write, destructive action, or external side effect automatically.
9. Mark the recovered state VERIFIED only after the replay and invariants pass; otherwise mark it UNKNOWN/BLOCKED.

## 4. Safety invariants

- Persistence is not authorization. A stored task manifest cannot grant new write permission.
- Every resumed action must pass current authorization checks again.
- A recorded action intent is not proof that the action occurred.
- An action with an unknown outcome is not automatically retried.
- Recovery replays state records only; it never re-executes external side effects.
- Explicit exclusions remain effective after restart.
- No raw hidden reasoning, credentials, or unrestricted conversation text is stored.
- Corruption never silently becomes success.
- A failed or incomplete recovery cannot reach DONE.

## 5. Threat model

| Threat / failure | Required control | Residual limitation |
| --- | --- | --- |
| Process crash during append | Complete-line framing; detect incomplete final line; preserve tail | Last in-flight event may remain unknown |
| Disk full or permission error | Propagate write failure; do not report persistence success | User must free space or repair permissions |
| Accidental file corruption | Schema, sequence, and hash-chain validation | Hash chain is not an authenticity mechanism |
| Snapshot interrupted | Temp file + same-directory atomic rename; retain previous valid snapshot | Filesystem semantics vary by Android/device |
| Duplicate process | Single-writer lock; block on uncertain ownership | First version does not support concurrent writers |
| Replayed external action | Never auto-replay side-effect events; require reconciliation | Manual reconciliation may be necessary |
| Sensitive data leakage | Data minimization; no secrets or raw conversation dumps | Local device access remains a device-security concern |
| Stale or incompatible format | Explicit schema version and migration gate | Unsupported versions require a controlled migration |

## 6. Data minimization and privacy

Persist only what is required to reconstruct state and audit observable actions: stable IDs, state transitions, authorization decisions, minimized target references, outcome status, timestamps, and evidence references.

Do not persist:
- passwords, API keys, access tokens, or authentication cookies;
- hidden chain-of-thought;
- complete raw user conversations;
- unnecessary personal or health information;
- full external payloads when a content hash or reference is sufficient.

File permissions should be restrictive (directory owner-only and files owner read/write where supported). Encryption at rest is not specified here; it requires a separate threat-model decision and platform-backed key-management design rather than a home-grown key.

## 7. Storage choice

| Option | Strengths | Weaknesses | Current assessment |
| --- | --- | --- | --- |
| JSONL append-only log | Transparent, append-oriented, low dependency footprint, easy to inspect | Replay cost grows; line/tail recovery must be explicit | Preferred event history for first local implementation |
| Embedded SQLite file | Transactions, constraints, indexes, query support | Adds package/runtime compatibility and migration complexity | Reconsider if query/concurrency needs justify it |
| JSON snapshots only | Simple to implement and restore | Weak audit history; whole-state rewrite and corruption risk | Not sufficient as the only persistence mechanism |

**Provisional choice:** JSONL event log plus periodic atomic snapshots. This is a design recommendation, not an implementation approval.

## 8. Acceptance test plan

Implementation must not start until these tests are specified and can be run deterministically:

1. Valid events append and replay in strict sequence.
2. Duplicate event IDs or sequence numbers are rejected.
3. Unsupported schema versions block recovery.
4. An incomplete final line is preserved and excluded from replay.
5. Corruption in the middle of the log blocks recovery without deleting source files.
6. Hash-chain mismatch is detected.
7. Snapshot creation uses temp-write/flush/rename and retains the previous valid snapshot on failure.
8. Replay from a snapshot produces the same state as replay from the beginning.
9. Unknown action outcomes are marked for reconciliation, not retried.
10. No write/destructive/external-side-effect event is automatically re-executed during recovery.
11. Missing authorization and explicit exclusions remain enforced after restart.
12. Disk-full, permission-denied, and lock-contention failures never report persistence success.
13. A second writer is rejected or blocked deterministically.
14. Sensitive fields and raw conversation content are rejected by the event schema.
15. Backup/restore reproduces the same verified state and evidence references.

## 9. Open decisions before implementation

- Target storage directory on Termux/Android and Linux desktop.
- Retention period and user-controlled deletion/export policy.
- Whether device-level encryption is sufficient or an additional encrypted container is required.
- Maximum log size and snapshot interval.
- Whether single-process/single-writer is acceptable for the first implementation.
- Exact event payload minimization and evidence-reference format.
- Filesystem guarantees on the actual iQOO/OriginOS/Termux environment.

These are unresolved. Do not invent values or implement defaults that silently settle them.

## 10. Go / no-go gate

**GO to implementation only when:**
- the design is reviewed;
- open decisions that affect privacy, recovery, or platform compatibility are resolved;
- acceptance tests are approved;
- target filesystem behavior has been preflighted;
- no external or cloud service is introduced.

Until then, v0.5.0 remains design-only. No persistent store, migration, encryption mechanism, or recovery code is implemented by this document.
