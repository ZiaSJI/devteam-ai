/** One DevTeam AI task, stored in host KV. Null means that stage is empty. */
export type WorkflowLedger = {
  taskId: string;
  plan: string | null;
  planApproval: string | null;
  patch: string | null;
  review: string | null;
  testPlan: string | null;
};

export type WorkflowStage =
  | "plan"
  | "plan_approval"
  | "patch"
  | "review"
  | "test_plan";

export type StageResult =
  | { ok: true; ledger: WorkflowLedger }
  | { ok: false; error: string; ledger: WorkflowLedger };

const ARTIFACT_KIND: Partial<Record<WorkflowStage, string>> = {
  plan: "plan",
  patch: "patch",
  review: "review",
  test_plan: "test-plan",
};

export function workflowKey(sessionId: string, taskId: string): string {
  return `workflow:${sessionId}:${taskId}`;
}

export function artifactKey(
  sessionId: string,
  taskId: string,
  kind: string,
): string {
  return `${sessionId}:${taskId}:${kind}`;
}

export function artifactKindFor(stage: WorkflowStage): string | undefined {
  return ARTIFACT_KIND[stage];
}

/** Kinds whose stored body is no longer current after this stage is recorded. */
export function clearedArtifactKinds(stage: WorkflowStage): string[] {
  switch (stage) {
    case "plan":
    case "plan_approval":
      return ["patch", "review", "test-plan"];
    case "patch":
      return ["review", "test-plan"];
    case "review":
      return ["test-plan"];
    case "test_plan":
      return [];
  }
}

export function emptyLedger(taskId: string): WorkflowLedger {
  return {
    taskId,
    plan: null,
    planApproval: null,
    patch: null,
    review: null,
    testPlan: null,
  };
}

export function readLedger(value: unknown, taskId: string): WorkflowLedger {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return emptyLedger(taskId);
  }
  const record = value as Record<string, unknown>;
  return {
    taskId,
    plan: textOrNull(record.plan),
    planApproval: textOrNull(record.planApproval),
    patch: textOrNull(record.patch),
    review: textOrNull(record.review),
    testPlan: textOrNull(record.testPlan),
  };
}

/**
 * Advance one stage. A new plan drops every later stage. A patch, review,
 * or test plan is refused until the previous stage is stored.
 */
export function applyStage(
  current: WorkflowLedger,
  stage: WorkflowStage,
  body: string,
): StageResult {
  if (stage === "plan") {
    return {
      ok: true,
      ledger: { ...emptyLedger(current.taskId), plan: body },
    };
  }

  if (stage === "plan_approval") {
    if (current.plan === null) {
      return {
        ok: false,
        error: "Cannot approve a plan before one is stored.",
        ledger: current,
      };
    }
    return {
      ok: true,
      ledger: {
        ...current,
        planApproval: body,
        patch: null,
        review: null,
        testPlan: null,
      },
    };
  }

  if (stage === "patch") {
    if (current.planApproval === null) {
      return {
        ok: false,
        error: "Cannot store a patch before the plan is approved.",
        ledger: current,
      };
    }
    return {
      ok: true,
      ledger: {
        ...current,
        patch: body,
        review: null,
        testPlan: null,
      },
    };
  }

  if (stage === "review") {
    if (current.patch === null) {
      return {
        ok: false,
        error: "Cannot store a review before a patch is stored.",
        ledger: current,
      };
    }
    return {
      ok: true,
      ledger: { ...current, review: body, testPlan: null },
    };
  }

  if (current.review === null) {
    return {
      ok: false,
      error: "Cannot store a test plan before a review is stored.",
      ledger: current,
    };
  }
  return { ok: true, ledger: { ...current, testPlan: body } };
}

function textOrNull(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}
