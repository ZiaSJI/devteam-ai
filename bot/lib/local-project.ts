import { readdir } from "node:fs/promises";
import { homedir } from "node:os";
import { delimiter, isAbsolute, join, relative, resolve } from "node:path";
import { diskFs, openRepoRoot } from "./disk-fs.js";

const MAX_HITS = 40;
const SEARCH_DEPTH = 3;
const SKIP_DIRS = new Set([
  "node_modules",
  "dist",
  "build",
  "coverage",
  ".git",
  ".hg",
  ".svn",
  ".next",
  ".turbo",
  ".cache",
  ".agent-serve",
  "Pods",
  "vendor",
]);
const STOP_WORDS = new Set([
  "the",
  "from",
  "read",
  "folder",
  "project",
  "local",
  "check",
  "code",
  "app",
  "mobile",
  "web",
  "android",
  "ios",
  "hybrid",
  "react",
  "native",
]);

export function localRepoKey(sessionId: string): string {
  return `local-repo:${sessionId}`;
}

export async function resolveLocalProject(raw: string): Promise<string> {
  const trimmed = raw.trim();
  if (trimmed === "/src" || trimmed === "/repo" || trimmed.startsWith("/src/") || trimmed.startsWith("/repo/")) {
    throw new Error(
      "Pass the absolute local project folder from find_local_project, not a workspace mount.",
    );
  }
  if (isAbsolute(trimmed)) {
    return openRepoRoot(trimmed);
  }
  const matches = await findLocalProjects(trimmed);
  if (matches.length === 1) {
    return matches[0]!;
  }
  if (matches.length === 0) {
    throw new Error(
      `No local project matched "${trimmed}". Name the project folder, such as medicentrix-hybrid-app-main.`,
    );
  }
  throw new Error(
    `Several local projects matched "${trimmed}": ${matches.join(", ")}. Name one folder.`,
  );
}

export async function findLocalProjects(query: string): Promise<string[]> {
  const needle = normalizeName(query);
  const tokens = significantTokens(query);
  if (needle === "" && tokens.length === 0) {
    return [];
  }
  const found = new Map<string, number>();
  for (const root of searchRoots()) {
    await collectMatches(root, 1, query, needle, tokens, found);
  }
  return [...found.entries()]
    .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]))
    .map(([path]) => path);
}

async function collectMatches(
  dir: string,
  depth: number,
  query: string,
  needle: string,
  tokens: string[],
  found: Map<string, number>,
): Promise<void> {
  if (depth > SEARCH_DEPTH) {
    return;
  }
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (!entry.isDirectory() || skipDir(entry.name)) {
      continue;
    }
    const path = join(dir, entry.name);
    const score = matchScore(query, needle, tokens, entry.name, path);
    if (score > 0) {
      try {
        found.set(await openRepoRoot(path), score);
      } catch {
        // Skip folders the agent is not allowed to open.
      }
      continue;
    }
    await collectMatches(path, depth + 1, query, needle, tokens, found);
  }
}

function matchScore(
  query: string,
  needle: string,
  tokens: string[],
  folderName: string,
  path: string,
): number {
  const name = normalizeName(folderName);
  const exact = needle !== "" && name === needle;
  const contained = needle.length >= 6 && name.includes(needle);
  const tokenHit = tokens.length > 0 && tokens.every((token) => name.includes(token));
  if (!exact && !contained && !tokenHit) {
    return 0;
  }
  let score = exact ? 30 : contained ? 20 : 10;
  const lowered = query.toLowerCase();
  const pathLower = path.toLowerCase();
  if (/\b(mobile|app|android|ios|hybrid|react native)\b/.test(lowered)) {
    if (/(react_native|hybrid|mobile|android|ios)/.test(pathLower)) {
      score += 8;
    }
    if (/\bweb\b/.test(pathLower)) {
      score -= 4;
    }
  }
  if (/\bweb\b/.test(lowered) && /\bweb\b/.test(pathLower)) {
    score += 8;
  }
  return score;
}

function significantTokens(query: string): string[] {
  return query
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length >= 4 && !STOP_WORDS.has(token));
}

function searchRoots(): string[] {
  const roots = [join(homedir(), "Desktop")];
  const extra = process.env.DEVTEAM_SEARCH_ROOTS;
  if (extra === undefined || extra.trim() === "") {
    return roots;
  }
  for (const part of extra.split(delimiter)) {
    const trimmed = part.trim();
    if (trimmed !== "" && isAbsolute(trimmed) && !roots.includes(trimmed)) {
      roots.push(trimmed);
    }
  }
  return roots;
}

function skipDir(name: string): boolean {
  return name.startsWith(".") || SKIP_DIRS.has(name);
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
