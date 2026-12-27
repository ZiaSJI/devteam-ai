import { defineAgent } from "@grok/agent-sdk";

export default defineAgent({
  description:
    "Audits a proposed unified diff against the plan file at plans/<taskId>.md. Use after a patch is stored. Pass the plan path and the diff.",
});
