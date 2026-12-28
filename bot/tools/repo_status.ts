import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import { openRepoRoot, resolveRepoRoot } from "../lib/disk-fs.js";
import { localRepoKey } from "../lib/local-project.js";

export default defineTool({
  description: prompt`
    Say which code tree this session can read.
    Call this before planning a new task.
    mode "repo" means the real project is mounted at /repo.
    mode "sample" means only the sample counter is mounted at /src.
    This tool does not change files.
  `,
  effect: "read",
  async execute(_input, ctx) {
    const stored = await ctx.host.kv.get(localRepoKey(ctx.session.id));
    const configured =
      typeof stored === "string" ? stored : resolveRepoRoot(process.env.DEVTEAM_REPO);
    if (configured === null) {
      return {
        mode: "sample" as const,
        root: "/src",
        hostPath: null,
      };
    }
    const hostPath = await openRepoRoot(configured);
    return {
      mode: "repo" as const,
      root: "/repo",
      hostPath,
    };
  },
});
