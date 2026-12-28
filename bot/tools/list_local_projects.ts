import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { listLocalProjects } from "../lib/local-project.js";

export default defineTool({
  description: prompt`
    List local project folders on this computer.
    Use this when a question may span several repos, or when the user did not name one folder.
    Searches Desktop, Documents, Projects, and other common home folders, plus any absolute folders in DEVTEAM_SEARCH_ROOTS.
    A folder counts as a project when it has .git, package.json, composer.json, build.gradle, pubspec.yaml, or an .xcodeproj.
    Optional query filters the list by folder name.
    Returns absolute directories. Does not edit files.
  `,
  inputSchema: z.object({
    query: z.string().min(1).max(200).optional(),
  }),
  effect: "read",
  async execute({ query }) {
    const matches = await listLocalProjects(query);
    return { query: query ?? null, count: matches.length, matches };
  },
});
