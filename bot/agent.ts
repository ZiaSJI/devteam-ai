import { defineAgent } from "@grok/agent-sdk";
import { projectFilesystem } from "./lib/project.js";
import { runtimeModel } from "./lib/runtime-model.js";

export default defineAgent({
  name: "DevTeam AI",
  description:
    "Coordinates Planner, Developer, and Reviewer. Returns a plan, a proposed patch, an independent review, and a test plan. Does not apply changes.",
  // Shared object: the playground picker mutates it, and the next turn reads it.
  model: runtimeModel,
  local: { sandbox: true },
  // File tools stay on so Planner, Developer, and Reviewer can read the tree.
  // The orchestrator does not use them; instructions forbid that.
  tools: ["task", "read", "grep", "glob", "ls"],
  workspace: "/",
  fs: projectFilesystem,
});
