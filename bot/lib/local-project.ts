import { readdir } from "node:fs/promises";
import { homedir } from "node:os";
import { isAbsolute, join, relative, resolve } from "node:path";
import { diskFs, openRepoRoot } from "./disk-fs.js";

const MAX_HITS = 40;
const SEARCH_ROOTS = [
  join(homedir(), "Desktop", "android_project"),
  join(homedir(), "Desktop"),
];

export function localRepoKey(sessionId: string): string {
  return `local-repo:${sessionId}`;
}

export async function resolveLocalProject(raw: string): Promise<string> {
  const trimmed = raw.trim();
  if (isAbsolute(trimmed)) {
    return openRepoRoot(trimmed);
  }
  const matches = await findLocalProjects(trimmed);
  if (matches.length === 1) {
    return matches[0]!;
  }
  if (matches.length === 0) {
    throw new Error(
      `No local project matched "${trimmed}". Name the project folder, such as falls-android-beanstalk.`,
    );
  }
  throw new Error(
    `Several local projects matched "${trimmed}": ${matches.join(", ")}. Name one folder.`,
  );
}

export async function findLocalProjects(query: string): Promise<string[]> {
  const needle = normalizeName(query);
  if (needle === "") {
    return [];
  }
  const found = new Set<string>();
  for (const root of SEARCH_ROOTS) {
    let entries;
    try {
      entries = await readdir(root, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (!entry.isDirectory() || entry.name.startsWith(".")) {
        continue;
      }
      const name = normalizeName(entry.name);
      if (name === needle || (needle.length >= 6 && name.includes(needle))) {
        found.add(await openRepoRoot(join(root, entry.name)));
      }
    }
  }
  return [...found].sort();
}

function normalizeName(value: string): string {
  return value
    .toLowerCase()
    .replace(/\b(the|from|read|folder|project)\b/g, " ")
    .replace(/[^a-z0-9]+/g, "");
}

export async function searchLocalProject(
  root: string,
  pattern: string,
  glob?: string,
): Promise<Array<{ path: string; lineNumber: number; line: string }>> {
  const fs = diskFs(root);
  const hits: Array<{ path: string; lineNumber: number; line: string }> = [];
  for await (const hit of fs.grep({
    pattern,
    path: "/",
    glob,
    maxResults: MAX_HITS,
  })) {
    hits.push(hit);
    if (hits.length >= MAX_HITS) {
      break;
    }
  }
  return hits;
}

export async function readLocalFile(root: string, filePath: string): Promise<string> {
  const absolute = isAbsolute(filePath) ? resolve(filePath) : resolve(root, filePath);
  const rel = relative(root, absolute);
  if (rel.startsWith("..") || rel === "") {
    throw new Error("File path must stay inside the local project.");
  }
  const fsPath = `/${rel.split("\\").join("/")}`;
  const content = await diskFs(root).read(fsPath);
  if (typeof content !== "string") {
    throw new Error(`File is not text: ${fsPath}`);
  }
  return content;
}
