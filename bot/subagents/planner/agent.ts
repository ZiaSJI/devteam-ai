import { defineAgent } from "@grok/agent-sdk";

export default defineAgent({
  description:
    "Writes a cross-repo implementation plan from requirements and the files it reads. Names every affected local project. Returns the plan only. Does not edit files.",
});
