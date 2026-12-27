import { defineAgent } from "@grok/agent-sdk";

export default defineAgent({
  description:
    "Reads plans/<taskId>.md and proposes a unified diff that follows that plan. Use only after the user has approved the plan. Does not edit files.",
});
