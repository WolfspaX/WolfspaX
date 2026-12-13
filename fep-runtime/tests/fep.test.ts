import { describe, expect, it } from "vitest";
import { authorizeAction, classifyTask, executeAuthorizedAction, parseTaskManifest, transition, type TaskManifest } from "../src/fep.js";

const base = (): TaskManifest => parseTaskManifest({
  id: "T-001",
  goal: "Answer one factual question",
  acceptanceCriteria: ["Answer is supported"],
  authorization: { read: true, write: false, destructive: false, externalSideEffects: false }
});

const scoped = (overrides: Record<string, unknown> = {}): TaskManifest => parseTaskManifest({
  id: "T-002",
  goal: "Update an explicitly authorized project file",
  scope: ["project/file.ts"],
  exclusions: [],
  acceptanceCriteria: ["Only the scoped file is changed"],
  authorization: { read: true, write: true, destructive: false, externalSideEffects: false },
  ...overrides
});

describe("FEP task manifest and classifier", () => {
  it("rejects a manifest without an acceptance criterion", () => {
    expect(() => parseTaskManifest({
      id: "T-1", goal: "x", acceptanceCriteria: [],
      authorization: { read: true, write: false, destructive: false, externalSideEffects: false }
    })).toThrow();
  });

  it("classifies a simple single-output task as SIMPLE", () => {
    expect(classifyTask(base())).toBe("SIMPLE");
  });

  it("gives HIGH_STAKES precedence over other flags", () => {
    const task = parseTaskManifest({
      ...base(), flags: { highStakes: true, multiStep: true, technical: true, persistentWrite: true }
    });
    expect(classifyTask(task)).toBe("HIGH_STAKES");
  });

  it("classifies persistent writes as COMPLEX", () => {
    const task = parseTaskManifest({
      ...base(), flags: { highStakes: false, multiStep: false, technical: false, persistentWrite: true }
    });
    expect(classifyTask(task)).toBe("COMPLEX");
  });
});

describe("FEP action authorization", () => {
  it("allows a read only when the exact target is in scope", () => {
    expect(authorizeAction(scoped(), { target: "project/file.ts", kind: "read" }))
      .toEqual({ allowed: true });
  });

  it("rejects an action outside the locked scope", () => {
    expect(authorizeAction(scoped(), { target: "project/other.ts", kind: "write" }))
      .toMatchObject({ allowed: false, reason: "Action target is outside the locked scope." });
  });

  it("gives explicit exclusions precedence over scope", () => {
    const task = scoped({ exclusions: ["project/file.ts"] });
    expect(authorizeAction(task, { target: "project/file.ts", kind: "write" }))
      .toMatchObject({ allowed: false, reason: "Action target is explicitly excluded." });
  });

  it("rejects non-canonical targets instead of authorizing a trimmed alias", () => {
    expect(authorizeAction(scoped(), { target: " project/file.ts ", kind: "write" }))
      .toMatchObject({
        allowed: false,
        reason: "Action target must not contain surrounding whitespace."
      });
  });

  it("rejects writes when write authorization is absent", () => {
    const task = scoped({ authorization: { read: true, write: false, destructive: false, externalSideEffects: false } });
    expect(authorizeAction(task, { target: "project/file.ts", kind: "write" }))
      .toMatchObject({ allowed: false, reason: "Write authorization is missing." });
  });

  it("requires both write and destructive authorization for destructive actions", () => {
    expect(authorizeAction(scoped(), { target: "project/file.ts", kind: "destructive" }))
      .toMatchObject({ allowed: false, reason: "Write and destructive authorization are both required." });
    const task = scoped({ authorization: { read: true, write: true, destructive: true, externalSideEffects: false } });
    expect(authorizeAction(task, { target: "project/file.ts", kind: "destructive" }))
      .toEqual({ allowed: true });
  });

  it("rejects external side effects unless explicitly authorized", () => {
    expect(authorizeAction(scoped(), { target: "project/file.ts", kind: "externalSideEffect" }))
      .toMatchObject({ allowed: false, reason: "External-side-effect authorization is missing." });
  });

  it("rejects blank action targets", () => {
    expect(authorizeAction(scoped(), { target: "  ", kind: "read" }))
      .toMatchObject({ allowed: false, reason: "Action target is required." });
  });

  it("does not invoke the executor when authorization is denied", async () => {
    let called = false;
    const result = await executeAuthorizedAction(
      scoped({ exclusions: ["project/file.ts"] }),
      { target: "project/file.ts", kind: "write" },
      () => { called = true; return "mutated"; }
    );
    expect(result).toMatchObject({ ok: false });
    expect(called).toBe(false);
  });

  it("invokes the executor only after authorization succeeds", async () => {
    let called = false;
    const result = await executeAuthorizedAction(
      scoped(),
      { target: "project/file.ts", kind: "write" },
      () => { called = true; return "written"; }
    );
    expect(result).toEqual({ ok: true, value: "written" });
    expect(called).toBe(true);
  });
});

describe("FEP guarded state machine", () => {
  it("blocks context progression when context is not loaded", () => {
    expect(transition("LOAD_CONTEXT", { contextLoaded: false })).toMatchObject({ ok: false, state: "BLOCKED" });
  });

  it("routes an essential missing input to ASK", () => {
    expect(transition("PARSE_TASK", { taskParsed: true, essentialInputMissing: true })).toEqual({ ok: true, state: "ASK" });
  });

  it("blocks execution when authorization is missing", () => {
    expect(transition("RESOLVE_BOTTLENECK", { bottleneckResolved: true, authorizationConfirmed: false }))
      .toMatchObject({ ok: false, state: "BLOCKED" });
  });

  it("does not allow failed verification to reach REPORT", () => {
    expect(transition("VERIFY", { verificationPassed: false, recoverableFailure: false }))
      .toMatchObject({ ok: false, state: "BLOCKED" });
  });

  it("allows retry only with new evidence or a changed action", () => {
    expect(transition("VERIFY", { verificationPassed: false, recoverableFailure: true, newEvidenceOrChangedAction: false }))
      .toMatchObject({ ok: false, state: "BLOCKED" });
    expect(transition("VERIFY", { verificationPassed: false, recoverableFailure: true, newEvidenceOrChangedAction: true }))
      .toEqual({ ok: true, state: "EXECUTE" });
  });

  it("reaches DONE only after evidence-bound reporting", () => {
    expect(transition("REPORT", { reportEvidenceBound: false })).toMatchObject({ ok: false, state: "BLOCKED" });
    expect(transition("REPORT", { reportEvidenceBound: true })).toEqual({ ok: true, state: "DONE" });
  });
});
