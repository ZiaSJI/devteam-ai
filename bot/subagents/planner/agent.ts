import { defineAgent } from "@grok/agent-sdk";

export default defineAgent({
  description:
    "Writes a step-by-step implementation plan from requirements and the files it reads. Use before any patch. Returns the plan only. Does not edit files.",
});
