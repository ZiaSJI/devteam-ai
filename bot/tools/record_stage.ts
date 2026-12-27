import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { planFileName, planProjectPath } from "../lib/project.js";
import {
  applyStage,
  artifactKey,
  artifactKindFor,
  clearedArtifactKinds,
  readLedger,
  workflowKey,
} from "../lib/workflow.js";

const inputSchema = z.object({
  taskId: z
    .string()
    .min(1)
    .max(80)
    .describe("Stable id for this task, reused on every later stage."),
  stage: z.enum([
    "plan",
    "plan_approval",
    "patch",
    "review",
    "test_plan",
  ]),
  body: z
    .string()
    .min(1)
    .max(80_000)
    .describe("The plan, approval note, unified diff, review, or test plan."),
});

export default defineTool({
  description: prompt`
    Store one DevTeam AI stage for this session.
    Order is plan, then plan_approval, then patch, then review, then test_plan.
    A new plan clears every later stage.
    A patch is rejected until plan_approval is stored.
    A review is rejected until a patch is stored.
    A test plan is rejected until a review is stored.
    Call plan_approval only after the user approves in a later message.
    Stage plan writes plans/<taskId>.md in the project. Later stages refresh that file from the stored plan.
    Reviewer reads that file. This tool does not edit source files.
  `,
  inputSchema,
  effect: "write",
  dryRunResult: ({ taskId, stage }) => ({
    ok: false,
    dryRun: true,
    taskId,
    stage,
  }),
  async execute({ taskId, stage, body }, ctx) {
    const key = workflowKey(ctx.session.id, taskId);
    const current = readLedger(await ctx.host.kv.get(key), taskId);
    const result = applyStage(current, stage, body);
    if (!result.ok) {
      throw new Error(result.error);
    }

    const planPath = planProjectPath(taskId);
    if (result.ledger.plan) {
      await ctx.host.files.write(planFileName(taskId), result.ledger.plan, {
        scope: { kind: "session", sessionId: ctx.session.id },
      });
    }

    await ctx.host.kv.put(key, result.ledger);
    const storedKind = artifactKindFor(stage);
    if (storedKind) {
      await ctx.artifacts.tag({
        kind: storedKind,
        key: artifactKey(ctx.session.id, taskId, storedKind),
        title: `${storedKind} for ${taskId}`,
        data: { taskId, body, status: "stored" },
      });
    }
    const hadBody: Record<string, string | null> = {
      patch: current.patch,
      review: current.review,
      "test-plan": current.testPlan,
    };
    for (const kind of clearedArtifactKinds(stage)) {
      if (!hadBody[kind]) {
        continue;
      }
      await ctx.artifacts.tag({
        kind,
        key: artifactKey(ctx.session.id, taskId, kind),
        title: `${kind} for ${taskId} cleared`,
        data: { taskId, body: "", status: "cleared" },
      });
    }
    return {
      ok: true as const,
      stage,
      taskId,
      planPath,
      ledger: result.ledger,
    };
  },
});
