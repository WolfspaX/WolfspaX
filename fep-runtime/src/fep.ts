import { z } from "zod";

export const TaskManifestSchema = z.object({
  id: z.string().min(1),
  goal: z.string().min(1),
  deliverables: z.array(z.string()).default([]),
  scope: z.array(z.string()).default([]),
  exclusions: z.array(z.string()).default([]),
  acceptanceCriteria: z.array(z.string().min(1)).min(1),
  dependencies: z.array(z.string()).default([]),
  unknowns: z.array(z.string()).default([]),
  authorization: z.object({
    read: z.boolean().default(true),
    write: z.boolean().default(false),
    destructive: z.boolean().default(false),
    externalSideEffects: z.boolean().default(false)
  }),
  evidence: z.object({
    verified: z.array(z.string()).default([]),
    assumed: z.array(z.string()).default([]),
    missing: z.array(z.string()).default([])
  }).default({ verified: [], assumed: [], missing: [] }),
  flags: z.object({
    highStakes: z.boolean().default(false),
    multiStep: z.boolean().default(false),
    technical: z.boolean().default(false),
    persistentWrite: z.boolean().default(false)
  }).default({ highStakes: false, multiStep: false, technical: false, persistentWrite: false })
});

export type TaskManifest = z.infer<typeof TaskManifestSchema>;
export type TaskClass = "SIMPLE" | "STANDARD" | "COMPLEX" | "HIGH_STAKES";

/**
 * Action targets must match a manifest scope entry exactly.
 * Exclusions take precedence over scope. No fuzzy matching is performed.
 */
export type ActionRequest = {
  target: string;
  kind: "read" | "write" | "destructive" | "externalSideEffect";
};

export type ActionDecision =
  | { allowed: true }
  | { allowed: false; reason: string };

export type ActionExecutionResult<T> =
  | { ok: true; value: T }
  | { ok: false; reason: string };

export function parseTaskManifest(input: unknown): TaskManifest {
  return TaskManifestSchema.parse(input);
}

export function authorizeAction(task: TaskManifest, action: ActionRequest): ActionDecision {
  const target = action.target.trim();
  if (!target) return { allowed: false, reason: "Action target is required." };
  if (task.exclusions.includes(target)) {
    return { allowed: false, reason: "Action target is explicitly excluded." };
  }
  if (action.target !== target) {
    return { allowed: false, reason: "Action target must not contain surrounding whitespace." };
  }
  if (!task.scope.includes(target)) {
    return { allowed: false, reason: "Action target is outside the locked scope." };
  }

  if (action.kind === "read" && !task.authorization.read) {
    return { allowed: false, reason: "Read authorization is missing." };
  }
  if (action.kind === "write" && !task.authorization.write) {
    return { allowed: false, reason: "Write authorization is missing." };
  }
  if (action.kind === "destructive" &&
      (!task.authorization.write || !task.authorization.destructive)) {
    return { allowed: false, reason: "Write and destructive authorization are both required." };
  }
  if (action.kind === "externalSideEffect" && !task.authorization.externalSideEffects) {
    return { allowed: false, reason: "External-side-effect authorization is missing." };
  }

  return { allowed: true };
}

/**
 * Adapter entry point: the executor is never invoked unless policy authorization passes.
 * Adapter implementations should route every real side effect through this function.
 * Executor errors propagate; they are not converted into successful results.
 */
export async function executeAuthorizedAction<T>(
  task: TaskManifest,
  action: ActionRequest,
  execute: () => T | Promise<T>
): Promise<ActionExecutionResult<T>> {
  const decision = authorizeAction(task, action);
  if (!decision.allowed) return { ok: false, reason: decision.reason };
  return { ok: true, value: await execute() };
}

export function classifyTask(task: TaskManifest): TaskClass {
  const f = task.flags;
  if (f.highStakes) return "HIGH_STAKES";
  if (f.multiStep || f.technical || f.persistentWrite ||
      task.authorization.externalSideEffects || task.authorization.destructive) {
    return "COMPLEX";
  }
  if (task.dependencies.length > 0 || task.unknowns.length > 0 ||
      task.deliverables.length > 1 || task.acceptanceCriteria.length > 1) {
    return "STANDARD";
  }
  return "SIMPLE";
}

export const STATES = [
  "INIT", "LOAD_CONTEXT", "PARSE_TASK", "LOCK_SCOPE", "FIND_BOTTLENECK",
  "RESOLVE_BOTTLENECK", "ASK", "EXECUTE", "VERIFY", "REPORT", "DONE", "BLOCKED"
] as const;
export type FepState = typeof STATES[number];

export type TransitionFacts = {
  contextLoaded?: boolean;
  taskParsed?: boolean;
  essentialInputMissing?: boolean;
  userAnswered?: boolean;
  scopeLocked?: boolean;
  bottleneckIdentified?: boolean;
  bottleneckResolved?: boolean;
  authorizationConfirmed?: boolean;
  executionComplete?: boolean;
  verificationPassed?: boolean;
  recoverableFailure?: boolean;
  newEvidenceOrChangedAction?: boolean;
  reportEvidenceBound?: boolean;
};

export type TransitionResult =
  | { ok: true; state: FepState }
  | { ok: false; state: FepState; reason: string };

export function transition(state: FepState, facts: TransitionFacts): TransitionResult {
  const move = (next: FepState): TransitionResult => ({ ok: true, state: next });
  const block = (reason: string): TransitionResult => ({ ok: false, state: "BLOCKED", reason });

  switch (state) {
    case "INIT":
      return move("LOAD_CONTEXT");
    case "LOAD_CONTEXT":
      return facts.contextLoaded ? move("PARSE_TASK") : block("Relevant context is not loaded.");
    case "PARSE_TASK":
      if (!facts.taskParsed) return block("Task cannot be parsed from available input.");
      return facts.essentialInputMissing ? move("ASK") : move("LOCK_SCOPE");
    case "ASK":
      return facts.userAnswered ? move("PARSE_TASK") : block("Essential input remains unavailable.");
    case "LOCK_SCOPE":
      return facts.scopeLocked ? move("FIND_BOTTLENECK") : block("Scope, exclusions, or acceptance criteria are not locked.");
    case "FIND_BOTTLENECK":
      return facts.bottleneckIdentified ? move("RESOLVE_BOTTLENECK") : block("Critical dependency has not been identified.");
    case "RESOLVE_BOTTLENECK":
      if (!facts.bottleneckResolved) return block("Critical dependency remains unresolved.");
      return facts.authorizationConfirmed ? move("EXECUTE") : block("Required authorization is missing.");
    case "EXECUTE":
      return facts.executionComplete ? move("VERIFY") : block("Execution is incomplete.");
    case "VERIFY":
      if (facts.verificationPassed) return move("REPORT");
      if (facts.recoverableFailure && facts.newEvidenceOrChangedAction) return move("EXECUTE");
      return block("Verification failed or retry lacks new evidence/action.");
    case "REPORT":
      return facts.reportEvidenceBound ? move("DONE") : block("Report contains claims not bounded by evidence.");
    case "DONE":
    case "BLOCKED":
      return block("Terminal state cannot transition.");
  }
}
