import { defineAgent } from "@grok/agent-sdk";
import { projectFilesystem } from "./lib/project.js";
import { runtimeModel } from "./lib/runtime-model.js";

export default defineAgent({
  name: "DevTeam AI",
  description:
    "Project hub over local repos. Finds every project a question touches, stores a gated plan, then writes Cursor markdown briefs. Does not apply changes.",
  // Shared object: the playground picker mutates it, and the next turn reads it.
  model: runtimeModel,
  local: { sandbox: true },
  // File tools stay on so Planner, Developer, and Reviewer can read the tree.
  // The orchestrator does not use them; instructions forbid that.
  tools: ["task", "read", "grep", "glob", "ls"],
  workspace: "/",
  fs: projectFilesystem,
});
