import { readdir, rm, stat } from "node:fs/promises";
import { dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const SAFE_SESSION_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;
const PROJECT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const DEFAULT_STATE_ROOT = join(PROJECT_ROOT, ".agent-serve", "devteam-ai");

export type DeleteChatResult =
  | { ok: true; sessionId: string }
  | { ok: false; status: 400 | 404; error: string; message: string };

export function isSafeSessionId(sessionId: string): boolean {
  return (
    SAFE_SESSION_ID.test(sessionId) &&
    !sessionId.includes("..") &&
    !sessionId.includes("/") &&
    !sessionId.includes("\\")
  );
}

export function localStateRoot(): string {
  const fromEnv = process.env.DEVTEAM_STATE_ROOT?.trim();
  return fromEnv && fromEnv.length > 0 ? resolve(fromEnv) : DEFAULT_STATE_ROOT;
}

export async function deleteLocalChat(
  sessionId: string,
  artifactIds: readonly string[] = [],
  stateRoot = localStateRoot(),
): Promise<DeleteChatResult> {
  if (!isSafeSessionId(sessionId)) {
    return {
      ok: false,
      status: 400,
      error: "invalid_session_id",
      message: "Session id is not valid.",
    };
  }

  const sessionsDir = join(stateRoot, "sessions");
  const sessionDir = resolve(sessionsDir, sessionId);
  if (!isInside(sessionsDir, sessionDir)) {
    return {
      ok: false,
      status: 400,
      error: "invalid_session_id",
      message: "Session id is not valid.",
    };
  }

  const recordPath = join(sessionDir, "session.json");
  if (!(await exists(recordPath))) {
    return {
      ok: false,
      status: 404,
      error: "not_found",
      message: "No such chat.",
    };
  }

  await rm(sessionDir, { recursive: true, force: true });
  await rm(join(stateRoot, "files", "sessions", sessionId), {
    recursive: true,
    force: true,
  });
  await deleteMatchingKv(stateRoot, sessionId);
  await deleteArtifactFiles(stateRoot, artifactIds);

  return { ok: true, sessionId };
}

function isInside(parent: string, child: string): boolean {
  const root = resolve(parent);
  const target = resolve(child);
  return target === root || target.startsWith(root + sep);
}

async function exists(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

async function deleteMatchingKv(
  stateRoot: string,
  sessionId: string,
): Promise<void> {
  const kvDir = join(stateRoot, "kv");
  let names: string[];
  try {
    names = await readdir(kvDir);
  } catch {
    return;
  }
  await Promise.all(
    names.map(async (name) => {
      if (name.includes("/") || name.includes("\\") || name.includes("..")) {
        return;
      }
      const decoded = safeDecode(name);
      if (!decoded.includes(sessionId)) {
        return;
      }
      const path = resolve(kvDir, name);
      if (!isInside(kvDir, path)) {
        return;
      }
      await rm(path, { force: true });
    }),
  );
}

async function deleteArtifactFiles(
  stateRoot: string,
  artifactIds: readonly string[],
): Promise<void> {
  const artifactsDir = join(stateRoot, "artifacts");
  await Promise.all(
    artifactIds.map(async (id) => {
      if (!/^art_[A-Za-z0-9]+$/.test(id)) {
        return;
      }
      const path = resolve(artifactsDir, `${id}.json`);
      if (!isInside(artifactsDir, path)) {
        return;
      }
      await rm(path, { force: true });
    }),
  );
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}
