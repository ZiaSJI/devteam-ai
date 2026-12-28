import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  hostFs,
  readOnlyFs,
  tempFs,
  unionFs,
  type FileSystem,
  type FsContext,
} from "@grok/agent-sdk";
import { diskFs, openRepoRoot, resolveRepoRoot } from "./disk-fs.js";
import { localRepoKey } from "./local-project.js";

const sampleRoot = join(
  dirname(fileURLToPath(import.meta.url)),
  "../sandbox/workspace",
);

const counterSource = readFileSync(join(sampleRoot, "src/counter.ts"), "utf8");
const counterTestSource = readFileSync(
  join(sampleRoot, "src/counter.test.ts"),
  "utf8",
);

/** Shared read-only source. A plan file never lands on this mount. */
const source = readOnlyFs(
  tempFs({
    "/counter.ts": counterSource,
    "/counter.test.ts": counterTestSource,
  }),
);

const PLAN_TASK_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/;

export function isPlanTaskId(taskId: string): boolean {
  return PLAN_TASK_ID.test(taskId) && !taskId.includes("..");
}

/** File name inside the `/plans` mount. */
export function planFileName(taskId: string): string {
  if (!isPlanTaskId(taskId)) {
    throw new Error(
      "taskId must be a slug of letters, numbers, dots, underscores, or hyphens so the plan can be stored at plans/<taskId>.md.",
    );
  }
  return `${taskId}.md`;
}

/** Path the reviewer reads, relative to the project root. */
export function planProjectPath(taskId: string): string {
  return `plans/${planFileName(taskId)}`;
}

const BRIEF_FILE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,79}\.md$/;

export function isBriefFileName(name: string): boolean {
  return BRIEF_FILE.test(name) && !name.includes("..");
}

/** Session file path for one Cursor brief. */
export function briefFilePath(taskId: string, fileName: string): string {
  if (!isPlanTaskId(taskId)) {
    throw new Error(
      "taskId must be a slug of letters, numbers, dots, underscores, or hyphens so briefs can be stored.",
    );
  }
  if (!isBriefFileName(fileName)) {
    throw new Error(
      "Brief file names must be a slug ending in .md, such as index.md or my-app.md.",
    );
  }
  return `briefs/${taskId}/${fileName}`;
}

/** Path the reviewer reads for one stored brief. */
export function briefProjectPath(taskId: string, fileName: string): string {
  return `plans/${briefFilePath(taskId, fileName)}`;
}

/**
 * The project the Planner, Developer, and Reviewer read.
 * `DEVTEAM_REPO` mounts that directory read-only at `/repo`.
 * With no repo set, `/src` is the sample counter and stays read-only.
 * `plans/` is the stored plan for this session, also read-only to the model.
 * `record_stage` writes that file through host files, which this mount reads.
 */
export async function projectFilesystem(ctx: FsContext): Promise<FileSystem> {
  const files = ctx.host?.files;
  const plans = readOnlyFs(
    files
      ? hostFs(files.forSession(ctx.sessionId), "session")
      : tempFs(),
  );
  const stored = await ctx.host?.kv?.get(localRepoKey(ctx.sessionId));
  const configured =
    typeof stored === "string" ? stored : resolveRepoRoot(process.env.DEVTEAM_REPO);
  if (configured !== null) {
    const root = await openRepoRoot(configured);
    return unionFs({
      "/repo": readOnlyFs(diskFs(root)),
      "/plans": plans,
    });
  }
  return unionFs({
    "/src": source,
    "/plans": plans,
  });
}
