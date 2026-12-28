import { defineAgent } from "@grok/agent-sdk";

export default defineAgent({
  description:
    "Reads plans/<taskId>.md and writes Cursor markdown briefs: index.md plus one brief per affected repo. Use only after the user has approved the plan. Does not edit files.",
});
