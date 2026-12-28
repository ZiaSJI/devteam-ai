import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { searchAcrossProjects } from "../lib/local-project.js";

export default defineTool({
  description: prompt`
    Search several local project folders with one regular expression.
    Use this for a hub question that may span repos.
    roots are absolute project directories from list_local_projects or find_local_project.
    If roots is omitted, search the listed local projects.
    glob is optional, such as *.kt or *.{kt,xml,php}.
    Returns only roots that had hits, grouped by root. Does not edit files.
  `,
  inputSchema: z.object({
    pattern: z.string().min(1).max(200),
    roots: z.array(z.string().min(1).max(500)).max(40).optional(),
    glob: z.string().min(1).max(80).optional(),
  }),
  effect: "read",
  async execute({ pattern, roots, glob }) {
    const results = await searchAcrossProjects(roots, pattern, glob);
    return {
      pattern,
      matchRootCount: results.length,
      hitCount: results.reduce((sum, item) => sum + item.count, 0),
      results,
    };
  },
});
