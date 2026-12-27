import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { resolveLocalProject, searchLocalProject } from "../lib/local-project.js";

export default defineTool({
  description: prompt`
    Search a local project folder with a regular expression.
    Use this for a read-only question about code on this computer.
    root is the absolute project directory.
    glob is optional, such as *.kt or *.{kt,xml}.
    Returns up to 40 matching lines. Does not edit files.
  `,
  inputSchema: z.object({
    root: z.string().min(1).max(500),
    pattern: z.string().min(1).max(200),
    glob: z.string().min(1).max(80).optional(),
  }),
  effect: "read",
  async execute({ root, pattern, glob }) {
    const resolved = await resolveLocalProject(root);
    const hits = await searchLocalProject(resolved, pattern, glob);
    return { root: resolved, pattern, count: hits.length, hits };
  },
});
