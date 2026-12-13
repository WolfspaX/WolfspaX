import { describe, expect, it } from "vitest";
import { parseTaskManifest, type TaskManifest } from "../src/fep.js";
import { MockToolAdapter } from "../src/mock-adapter.js";

const makeTask = (
  authorization: {
    read: boolean;
    write: boolean;
    destructive: boolean;
    externalSideEffects: boolean;
  } = {
    read: true,
    write: false,
    destructive: false,
    externalSideEffects: false
  },
  exclusions: string[] = []
): TaskManifest => parseTaskManifest({
  id: "MOCK-001",
  goal: "Exercise the mock adapter under explicit policy gates",
  scope: ["records/item", "notifications/send"],
  exclusions,
  acceptanceCriteria: ["Every adapter operation is policy-authorized"],
  authorization
});

describe("FEP mock tool adapter", () => {
  it("allows a read of an exact in-scope target", async () => {
    const adapter = new MockToolAdapter(makeTask(), { "records/item": "original" });
    await expect(adapter.read("records/item"))
      .resolves.toEqual({ ok: true, value: "original" });
  });

  it("rejects a read outside scope", async () => {
    const adapter = new MockToolAdapter(makeTask(), { "records/item": "original" });
    await expect(adapter.read("records/other"))
      .resolves.toMatchObject({ ok: false, reason: "Action target is outside the locked scope." });
  });

  it("does not mutate state when a write is not authorized", async () => {
    const adapter = new MockToolAdapter(makeTask(), { "records/item": "original" });
    await expect(adapter.write("records/item", "changed"))
      .resolves.toMatchObject({ ok: false, reason: "Write authorization is missing." });
    await expect(adapter.read("records/item"))
      .resolves.toEqual({ ok: true, value: "original" });
  });

  it("rejects whitespace aliases before any state mutation", async () => {
    const adapter = new MockToolAdapter(
      makeTask({ read: true, write: true, destructive: false, externalSideEffects: false }),
      { "records/item": "original" }
    );
    await expect(adapter.write(" records/item ", "changed"))
      .resolves.toMatchObject({
        ok: false,
        reason: "Action target must not contain surrounding whitespace."
      });
    await expect(adapter.read("records/item"))
      .resolves.toEqual({ ok: true, value: "original" });
  });

  it("allows an authorized write and exposes the new value through a guarded read", async () => {
    const adapter = new MockToolAdapter(
      makeTask({ read: true, write: true, destructive: false, externalSideEffects: false }),
      { "records/item": "original" }
    );
    await expect(adapter.write("records/item", "changed"))
      .resolves.toEqual({ ok: true, value: undefined });
    await expect(adapter.read("records/item"))
      .resolves.toEqual({ ok: true, value: "changed" });
  });

  it("does not delete state without destructive authorization", async () => {
    const adapter = new MockToolAdapter(
      makeTask({ read: true, write: true, destructive: false, externalSideEffects: false }),
      { "records/item": "original" }
    );
    await expect(adapter.destroy("records/item"))
      .resolves.toMatchObject({
        ok: false,
        reason: "Write and destructive authorization are both required."
      });
    await expect(adapter.read("records/item"))
      .resolves.toEqual({ ok: true, value: "original" });
  });

  it("deletes state only when write and destructive permissions are both present", async () => {
    const adapter = new MockToolAdapter(
      makeTask({ read: true, write: true, destructive: true, externalSideEffects: false }),
      { "records/item": "original" }
    );
    await expect(adapter.destroy("records/item"))
      .resolves.toEqual({ ok: true, value: undefined });
    await expect(adapter.read("records/item"))
      .resolves.toEqual({ ok: true, value: undefined });
  });

  it("does not record an external effect without explicit authorization", async () => {
    const adapter = new MockToolAdapter(makeTask());
    await expect(adapter.externalSideEffect("notifications/send", { message: "test" }))
      .resolves.toMatchObject({
        ok: false,
        reason: "External-side-effect authorization is missing."
      });
    await expect(adapter.readExternalEffectCount("notifications/send"))
      .resolves.toEqual({ ok: true, value: 0 });
  });

  it("records a simulated external effect only when explicitly authorized", async () => {
    const adapter = new MockToolAdapter(
      makeTask({ read: true, write: false, destructive: false, externalSideEffects: true })
    );
    await expect(adapter.externalSideEffect("notifications/send", { message: "test" }))
      .resolves.toEqual({ ok: true, value: undefined });
    await expect(adapter.readExternalEffectCount("notifications/send"))
      .resolves.toEqual({ ok: true, value: 1 });
  });

  it("requires read authorization to inspect recorded external effects", async () => {
    const adapter = new MockToolAdapter(
      makeTask({ read: false, write: false, destructive: false, externalSideEffects: true })
    );
    await expect(adapter.readExternalEffectCount("notifications/send"))
      .resolves.toMatchObject({ ok: false, reason: "Read authorization is missing." });
  });

  it("gives explicit exclusions precedence over adapter scope", async () => {
    const adapter = new MockToolAdapter(
      makeTask(
        { read: true, write: true, destructive: true, externalSideEffects: true },
        ["records/item"]
      ),
      { "records/item": "original" }
    );
    await expect(adapter.write("records/item", "changed"))
      .resolves.toMatchObject({ ok: false, reason: "Action target is explicitly excluded." });
    await expect(adapter.read("records/item"))
      .resolves.toEqual({ ok: false, reason: "Action target is explicitly excluded." });
  });
});
