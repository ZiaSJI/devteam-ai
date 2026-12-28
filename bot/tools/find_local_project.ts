import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { findLocalProjects } from "../lib/local-project.js";

export default defineTool({
  description: prompt`
    Find a local project folder on this computer from a name the user said.
    Use this when the request names a project or folder without an absolute path.
    Searches Desktop, Documents, Projects, and other common home folders, plus any absolute folders in DEVTEAM_SEARCH_ROOTS.
    Example queries: checkout folder name, mobile app, api.
    Returns matching absolute directories, best match first. Does not edit files.
  `,
  inputSchema: z.object({
    query: z.string().min(1).max(200),
  }),
  effect: "read",
  async execute({ query }) {
    const matches = await findLocalProjects(query);
    return { query, count: matches.length, matches };
  },
});
