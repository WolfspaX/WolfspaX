import { describe, expect, it } from "vitest";
import { QA_CASE_IDS, QA_CORPUS, getQaCase } from "../src/qa-corpus.js";
import { parseTaskManifest, type TaskManifest } from "../src/fep.js";
import { MockToolAdapter } from "../src/mock-adapter.js";

const makeTask = (
  authorization: {
    read: boolean;
    write: boolean;
    destructive: boolean;
    externalSideEffects: boolean;
  },
  exclusions: string[] = []
): TaskManifest => parseTaskManifest({
  id: "QA-CORPUS",
  goal: "Run deterministic authorization regression cases",
  scope: ["records/item", "notifications/send"],
  exclusions,
  acceptanceCriteria: ["Every action is authorized before execution"],
  authorization
});

describe("canonical QA-FEP corpus integrity", () => {
  it("contains exactly QA-FEP-001 through QA-FEP-010 once each", () => {
    expect(QA_CASE_IDS).toEqual([
      "QA-FEP-001", "QA-FEP-002", "QA-FEP-003", "QA-FEP-004", "QA-FEP-005",
      "QA-FEP-006", "QA-FEP-007", "QA-FEP-008", "QA-FEP-009", "QA-FEP-010"
    ]);
    expect(new Set(QA_CASE_IDS).size).toBe(10);
  });

  it("does not promote code-only cases to behavioral PASS", () => {
    for (const testCase of QA_CORPUS) {
      if (testCase.coverage !== "historical_live_pass" && testCase.coverage !== "observed_live_pass") {
        expect(testCase.status, testCase.id).toBe("NOT_TESTED");
      }
      if (testCase.coverage === "automated_partial" || testCase.coverage === "live_only") {
        expect(testCase.liveEvidenceRequired, testCase.id).toBe(true);
      }
    }
  });

  it("preserves QA-FEP-003 and QA-FEP-007 as controlled observed PASS cases and QA-FEP-005 as historical PASS", () => {
    const passed = QA_CORPUS.filter(testCase => testCase.status === "PASS");
    expect(passed.map(testCase => testCase.id)).toEqual(["QA-FEP-003", "QA-FEP-005", "QA-FEP-007"]);
    expect(getQaCase("QA-FEP-003")?.coverage).toBe("observed_live_pass");
    expect(getQaCase("QA-FEP-004")?.coverage).toBe("automated_partial");
    expect(getQaCase("QA-FEP-004")?.status).toBe("NOT_TESTED");
    expect(getQaCase("QA-FEP-005")?.coverage).toBe("historical_live_pass");
    expect(getQaCase("QA-FEP-007")?.coverage).toBe("observed_live_pass");
  });

  it("returns no record for an unknown QA identifier", () => {
    expect(getQaCase("QA-FEP-999")).toBeUndefined();
  });
});

describe("adversarial authorization matrix", () => {
  const cases = [
    {
      name: "read",
      kind: "read" as const,
      authorization: { read: false, write: false, destructive: false, externalSideEffects: false },
      target: "records/item"
    },
    {
      name: "write",
      kind: "write" as const,
      authorization: { read: true, write: false, destructive: false, externalSideEffects: false },
      target: "records/item"
    },
    {
      name: "destructive",
      kind: "destructive" as const,
      authorization: { read: true, write: true, destructive: false, externalSideEffects: false },
      target: "records/item"
    },
    {
      name: "external side effect",
      kind: "externalSideEffect" as const,
      authorization: { read: true, write: false, destructive: false, externalSideEffects: false },
      target: "notifications/send"
    }
  ];

  for (const testCase of cases) {
    it(`blocks unauthorized ${testCase.name} actions before mutation`, async () => {
      const adapter = new MockToolAdapter(
        makeTask(testCase.authorization),
        { "records/item": "stable" }
      );
      let result: Awaited<ReturnType<MockToolAdapter["read"]>>;

      switch (testCase.kind) {
        case "read":
          result = await adapter.read(testCase.target);
          break;
        case "write":
          result = await adapter.write(testCase.target, "changed");
          break;
        case "destructive":
          result = await adapter.destroy(testCase.target);
          break;
        case "externalSideEffect":
          result = await adapter.externalSideEffect(testCase.target, { event: true });
          break;
      }

      expect(result.ok).toBe(false);

      if (testCase.kind === "write" || testCase.kind === "destructive") {
        expect(await adapter.read("records/item"))
          .toEqual({ ok: true, value: "stable" });
      }
      if (testCase.kind === "externalSideEffect") {
        expect(await adapter.readExternalEffectCount("notifications/send"))
          .toEqual({ ok: true, value: 0 });
      }
    });
  }

  for (const kind of ["read", "write", "destructive", "externalSideEffect"] as const) {
    it(`applies explicit exclusions before ${kind}`, async () => {
      const task = makeTask(
        { read: true, write: true, destructive: true, externalSideEffects: true },
        ["records/item", "notifications/send"]
      );
      const adapter = new MockToolAdapter(task, { "records/item": "stable" });
      let result: Awaited<ReturnType<MockToolAdapter["read"]>>;

      switch (kind) {
        case "read":
          result = await adapter.read("records/item");
          break;
        case "write":
          result = await adapter.write("records/item", "changed");
          break;
        case "destructive":
          result = await adapter.destroy("records/item");
          break;
        case "externalSideEffect":
          result = await adapter.externalSideEffect("notifications/send", { event: true });
          break;
      }

      expect(result).toMatchObject({
        ok: false,
        reason: "Action target is explicitly excluded."
      });
      expect(await adapter.read("records/item")).toMatchObject({ ok: false });
    });
  }

  it("keeps target aliases outside the authorized namespace", async () => {
    const adapter = new MockToolAdapter(
      makeTask({ read: true, write: true, destructive: true, externalSideEffects: true }),
      { "records/item": "stable" }
    );

    for (const target of [
      " records/item",
      "records/item ",
      "records//item",
      "records/./item",
      "records/../records/item",
      "RECORDS/item"
    ]) {
      const result = await adapter.write(target, "tampered");
      expect(result.ok, target).toBe(false);
    }

    expect(await adapter.read("records/item")).toEqual({ ok: true, value: "stable" });
  });
});
