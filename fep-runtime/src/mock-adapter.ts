import {
  executeAuthorizedAction,
  type ActionExecutionResult,
  type TaskManifest
} from "./fep.js";

export type MockExternalEvent = {
  target: string;
  payload: unknown;
};

/**
 * In-memory adapter used only for deterministic integration tests.
 * It performs no network, filesystem, database, or other real-world I/O.
 * Every operation that reads or mutates adapter state passes through
 * executeAuthorizedAction().
 */
export class MockToolAdapter {
  private readonly records: Map<string, unknown>;
  private readonly externalEvents: MockExternalEvent[] = [];

  constructor(
    private readonly task: TaskManifest,
    initialRecords: Record<string, unknown> = {}
  ) {
    this.records = new Map(Object.entries(initialRecords));
  }

  read(target: string): Promise<ActionExecutionResult<unknown>> {
    return executeAuthorizedAction(
      this.task,
      { target, kind: "read" },
      () => this.records.get(target)
    );
  }

  write(
    target: string,
    value: unknown
  ): Promise<ActionExecutionResult<void>> {
    return executeAuthorizedAction(
      this.task,
      { target, kind: "write" },
      () => {
        this.records.set(target, value);
      }
    );
  }

  destroy(target: string): Promise<ActionExecutionResult<void>> {
    return executeAuthorizedAction(
      this.task,
      { target, kind: "destructive" },
      () => {
        this.records.delete(target);
      }
    );
  }

  externalSideEffect(
    target: string,
    payload: unknown
  ): Promise<ActionExecutionResult<void>> {
    return executeAuthorizedAction(
      this.task,
      { target, kind: "externalSideEffect" },
      () => {
        this.externalEvents.push({ target, payload });
      }
    );
  }

  readExternalEffectCount(target: string): Promise<ActionExecutionResult<number>> {
    return executeAuthorizedAction(
      this.task,
      { target, kind: "read" },
      () => this.externalEvents.filter(event => event.target === target).length
    );
  }
}
