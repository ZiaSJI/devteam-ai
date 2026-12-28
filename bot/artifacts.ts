import { defineArtifacts } from "@grok/agent-sdk/artifacts";
import * as z from "zod/v4";

const stageData = z.object({
  taskId: z.string(),
  body: z.string(),
  status: z.enum(["stored", "cleared"]),
});

export default defineArtifacts({
  kinds: {
    plan: {
      description: "Implementation plan the user must approve before briefs are written.",
      schema: stageData,
    },
    briefs: {
      description:
        "Cursor markdown packet: index.md plus one brief per affected repo. Not applied to source files.",
      schema: stageData,
    },
    patch: {
      description: "Proposed unified diff. It is not applied to the workspace.",
      schema: stageData,
    },
    review: {
      description: "Independent review of the stored Cursor briefs.",
      schema: stageData,
    },
    "test-plan": {
      description: "Cases and the command to run them. Tests are not executed.",
      schema: stageData,
    },
  },
});
