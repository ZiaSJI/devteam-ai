import { defineAgent } from "@grok/agent-sdk";

export default defineAgent({
  description:
    "Audits stored Cursor briefs against the plan file at plans/<taskId>.md. Use after briefs are stored. Pass the plan path and the brief paths.",
});
