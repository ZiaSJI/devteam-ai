import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { briefProjectPath, isPlanTaskId, planProjectPath } from "../lib/project.js";
import { emptyLedger, readLedger, workflowKey } from "../lib/workflow.js";

export default defineTool({
  description: prompt`
    Read the stored DevTeam AI ledger for one task in this session.
    Use it before continuing a task so you do not skip an approval.
    This tool does not change the ledger.
  `,
  inputSchema: z.object({
    taskId: z.string().min(1).max(80),
  }),
  effect: "read",
  async execute({ taskId }, ctx) {
    const stored = await ctx.host.kv.get(workflowKey(ctx.session.id, taskId));
    const planPathFor = (hasPlan: boolean): string | null =>
      hasPlan && isPlanTaskId(taskId) ? planProjectPath(taskId) : null;
    if (stored === undefined) {
      return {
        found: false as const,
        planPath: null,
        briefIndexPath: null,
        ledger: emptyLedger(taskId),
      };
    }
    const ledger = readLedger(stored, taskId);
    return {
      found: true as const,
      planPath: planPathFor(ledger.plan !== null),
      briefIndexPath:
        ledger.briefs !== null && isPlanTaskId(taskId)
          ? briefProjectPath(taskId, "index.md")
          : null,
      ledger,
    };
  },
});
