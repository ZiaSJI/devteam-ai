import { basename } from "node:path";
import { defineEval, includes } from "@grok/agent-sdk/evals";
import { listLocalProjects } from "../bot/lib/local-project.js";

async function requireProject(folderName: string): Promise<void> {
  const projects = await listLocalProjects();
  if (!projects.some((path) => basename(path) === folderName)) {
    throw new Error(`skip:${folderName}`);
  }
}

export default defineEval({
  tags: ["audit"],
  cases: [
    {
      id: "sample-add",
      description:
        "A sample-counter audit answers from the built-in files and does not start a plan.",
      tags: ["audit", "portable"],
      async test(t) {
        await t.send(
          "Does the sample counter have an add method? Do not start a plan.",
        );
        t.succeeded();
        t.notCalledTool("record_stage");
        t.notEvent("subagent.called", { data: { name: "planner" } });
        t.check(t.reply, includes(/add/i));
      },
    },
    {
      id: "falls-delete",
      description:
        "A named local project audit finds the folder and cites file evidence.",
      tags: ["audit", "local"],
      async test(t) {
        try {
          await requireProject("falls-android-beanstalk");
        } catch {
          t.skip("falls-android-beanstalk is not on this computer.");
        }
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
      tags: ["audit", "local"],
      async test(t) {
        try {
          await requireProject("medicentrix-hybrid-app-main");
        } catch {
          t.skip("medicentrix-hybrid-app-main is not on this computer.");
        }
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
