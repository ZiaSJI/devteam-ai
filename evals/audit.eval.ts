import { defineEval, includes } from "@grok/agent-sdk/evals";

export default defineEval({
  tags: ["audit"],
  cases: [
    {
      id: "falls-delete",
      description:
        "A named local project audit finds the folder and cites file evidence.",
      async test(t) {
        await t.send(
          "Check the falls android beanstalk project and say whether delete-account exists. Do not start a plan.",
        );
        t.succeeded();
        t.calledTool("find_local_project");
        t.calledTool("open_local_project");
        t.calledTool("search_local_project");
        t.notCalledTool("record_stage");
        t.notEvent("subagent.called", { data: { name: "planner" } });
        t.check(t.reply, includes(/falls-android-beanstalk|android_project/i));
        t.check(t.reply, includes(/path:line|:\d+|Evidence/i));
      },
    },
    {
      id: "medicentrix-delete",
      description:
        "A second named local project audit also returns file evidence.",
      async test(t) {
        await t.send(
          "Check the medicentrix mobile app project and say whether delete functionality is present. Do not start a plan.",
        );
        t.succeeded();
        t.calledTool("find_local_project");
        t.calledTool("open_local_project");
        t.calledTool("search_local_project");
        t.notCalledTool("record_stage");
        t.notEvent("subagent.called", { data: { name: "planner" } });
        t.check(
          t.reply,
          includes(/medicentrix-hybrid-app-main|react_native/i),
        );
        t.check(t.reply, includes(/Delete Account|deleteUserAccount|SecurityScreen|path:line|Evidence/i));
      },
    },
  ],
});
