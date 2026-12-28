import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import {
  briefFilePath,
  briefProjectPath,
  isBriefFileName,
  planFileName,
  planProjectPath,
} from "../lib/project.js";
import {
  applyStage,
  artifactKey,
  artifactKindFor,
  clearedArtifactKinds,
  readLedger,
  workflowKey,
} from "../lib/workflow.js";

const briefFileSchema = z.object({
  name: z
    .string()
    .min(1)
    .max(84)
    .refine(isBriefFileName, "Brief file names must be a slug ending in .md."),
  body: z.string().min(1).max(40_000),
});

const inputSchema = z.object({
  taskId: z
    .string()
    .min(1)
    .max(80)
    .describe("Stable id for this task, reused on every later stage."),
  stage: z.enum([
    "plan",
    "plan_approval",
    "briefs",
    "patch",
    "review",
    "test_plan",
  ]),
  body: z
    .string()
    .min(1)
    .max(80_000)
    .describe("The plan, approval note, brief index, review, or test plan."),
  files: z
    .array(briefFileSchema)
    .min(2)
    .max(13)
    .optional()
    .describe(
      "Required for stage briefs. Include index.md and one markdown brief per affected repo.",
    ),
});

export default defineTool({
  description: prompt`
    Store one DevTeam AI stage for this session.
    Order is plan, then plan_approval, then briefs, then review.
    A new plan clears every later stage.
    Briefs are rejected until plan_approval is stored.
    A review is rejected until briefs are stored.
    Call plan_approval only after the user approves in a later message.
    Stage plan writes plans/<taskId>.md.
    Stage briefs writes plans/briefs/<taskId>/index.md and one file per repo.
    Pass files with index.md and each repo brief. body is the index text.
    Reviewer reads those files. This tool does not edit source files.
  `,
  inputSchema,
  effect: "write",
  dryRunResult: ({ taskId, stage }) => ({
    ok: false,
    dryRun: true,
    taskId,
    stage,
  }),
  async execute({ taskId, stage, body, files }, ctx) {
    if (stage === "briefs") {
      const names = new Set((files ?? []).map((file) => file.name));
      if (!files || !names.has("index.md")) {
        throw new Error(
          "Stage briefs needs files that include index.md and one brief per affected repo.",
        );
      }
    }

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

    const briefPaths: string[] = [];
    if (stage === "briefs" && files) {
      for (const file of files) {
        await ctx.host.files.write(briefFilePath(taskId, file.name), file.body, {
          scope: { kind: "session", sessionId: ctx.session.id },
        });
        briefPaths.push(briefProjectPath(taskId, file.name));
        await ctx.artifacts.tag({
          kind: "briefs",
          key: `${artifactKey(ctx.session.id, taskId, "briefs")}:${file.name}`,
          title: `${file.name} for ${taskId}`,
          data: { taskId, body: file.body, status: "stored" },
          contents: file.body,
          contentType: "text/markdown",
        });
      }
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
      briefs: current.briefs,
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
      briefPaths,
      ledger: result.ledger,
    };
  },
});
