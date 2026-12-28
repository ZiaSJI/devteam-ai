import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { localRepoKey, resolveLocalProject } from "../lib/local-project.js";

export default defineTool({
  description: prompt`
    Open one local project folder for this session, read-only.
    Call this when the user names a folder on this computer.
    path may be an absolute directory, or a folder name from list_local_projects or find_local_project.
    This tool does not edit files.
  `,
  inputSchema: z.object({
    path: z.string().min(1).max(500),
  }),
  effect: "write",
  dryRunResult: ({ path }) => ({ opened: false, path }),
  async execute({ path }, ctx) {
    const root = await resolveLocalProject(path);
    await ctx.host.kv.put(localRepoKey(ctx.session.id), root);
    return { opened: true as const, root };
  },
});
