import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { readLocalFile, resolveLocalProject } from "../lib/local-project.js";

export default defineTool({
  description: prompt`
    Read one text file from a local project folder.
    root is the absolute project directory.
    path is relative to that directory, or an absolute path inside it.
    Does not edit files.
  `,
  inputSchema: z.object({
    root: z.string().min(1).max(500),
    path: z.string().min(1).max(500),
  }),
  effect: "read",
  async execute({ root, path }) {
    const resolved = await resolveLocalProject(root);
    const content = await readLocalFile(resolved, path);
    return { root: resolved, path, content };
  },
});
