import { defineEval, includes } from "@grok/agent-sdk/evals";

export default defineEval({
  tags: ["smoke", "portable"],
  description:
    "A new task stores a plan and waits for approval before Developer runs.",
  async test(t) {
    await t.send(
      "Add a subtract method to the counter in src/counter.ts and a test in src/counter.test.ts. Follow the team workflow and stop for approval.",
    );
    t.succeeded();
    t.calledSubagent("planner");
    t.calledTool("record_stage", {
      input: { stage: "plan" },
      status: "completed",
    });
    t.notEvent("subagent.called", { data: { name: "developer" } });
    t.notEvent("subagent.called", { data: { name: "reviewer" } });
    t.noFailedActions();
    t.check(t.reply, includes(/approv/i));
  },
});
