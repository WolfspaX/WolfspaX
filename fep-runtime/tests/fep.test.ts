import { describe, expect, it } from "vitest";
import { classifyTask, parseTaskManifest, transition, type TaskManifest } from "../src/fep.js";

const base = (): TaskManifest => parseTaskManifest({
  id: "T-001",
  goal: "Answer one factual question",
  acceptanceCriteria: ["Answer is supported"],
  authorization: { read: true, write: false, destructive: false, externalSideEffects: false }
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
