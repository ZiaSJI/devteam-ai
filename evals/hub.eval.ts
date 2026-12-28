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
  tags: ["hub"],
  cases: [
    {
      id: "list-projects",
      description:
        "A hub question lists the local projects on this computer and does not write briefs.",
      tags: ["hub", "portable"],
      async test(t) {
        await t.send(
          "Which local projects can you see? Do not start a plan.",
        );
        t.succeeded();
        t.calledTool("list_local_projects");
        t.notCalledTool("record_stage");
        t.notEvent("subagent.called", { data: { name: "developer" } });
        t.check(t.reply, includes(/project|folder|none|no local/i));
      },
    },
    {
      id: "account-deletion",
      description:
        "A cross-project deletion question lists local repos, searches more than one, stores a plan, and stops.",
      tags: ["hub", "local"],
      async test(t) {
        try {
          await requireProject("falls-android-beanstalk");
        } catch {
          t.skip("Local deletion fixtures are not on this computer.");
        }
        await t.send(
          "Account deletion has to change. Which local projects does this touch? Store a plan and stop for approval.",
        );
        t.succeeded();
        t.calledTool("list_local_projects");
        t.calledTool("search_across_projects");
        t.calledSubagent("planner");
        t.calledTool("record_stage", {
          input: { stage: "plan" },
          status: "completed",
        });
        t.notEvent("subagent.called", { data: { name: "developer" } });
        t.notEvent("subagent.called", { data: { name: "reviewer" } });
        t.check(t.reply, includes(/approv/i));
        t.check(
          t.reply,
          includes(/falls-android-beanstalk|medicentrix-hybrid-app-main|spalive-api/i),
        );
      },
    },
    {
      id: "client-api",
      description:
        "A client and API deletion question cites evidence from both sides or says a side was missing.",
      tags: ["hub", "local"],
      async test(t) {
        try {
          await requireProject("medicentrix-hybrid-app-main");
          await requireProject("spalive-api");
        } catch {
          t.skip("Medicentrix or SpaLive API is not on this computer.");
        }
        await t.send(
          "Account deletion has to change. Compare the medicentrix mobile app and the spalive-api project. Do not write briefs yet.",
        );
        t.succeeded();
        t.calledTool("search_across_projects");
        t.calledTool("record_stage", {
          input: { stage: "plan" },
          status: "completed",
        });
        t.notEvent("subagent.called", { data: { name: "developer" } });
        t.check(
          t.reply,
          includes(/medicentrix-hybrid-app-main|react_native/i),
        );
        t.check(t.reply, includes(/spalive-api|delete_account/i));
      },
    },
    {
      id: "approve-briefs",
      description:
        "After the user approves, the hub stores index.md and one brief per affected repo.",
      tags: ["hub", "portable"],
      async test(t) {
        await t.send(
          "Add a subtract method to the counter and a test for it. Follow the hub workflow and stop for approval.",
        );
        t.succeeded();
        t.calledTool("record_stage", {
          input: { stage: "plan" },
          status: "completed",
        });
        t.notEvent("subagent.called", { data: { name: "developer" } });
        await t.send("approve");
        t.succeeded();
        t.calledTool("record_stage", {
          input: { stage: "plan_approval" },
          status: "completed",
        });
        t.calledSubagent("developer");
        t.calledTool("record_stage", {
          input: { stage: "briefs" },
          status: "completed",
        });
        t.taggedArtifact("briefs");
        t.check(t.reply, includes(/index\.md|briefs/i));
      },
    },
  ],
});
