import { existsSync } from "node:fs";
import { readFile, readdir, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { delimiter, isAbsolute, join, relative, resolve } from "node:path";
import { diskFs, openRepoRoot } from "./disk-fs.js";

const MAX_HITS = 40;
const MAX_PROJECTS = 40;
const MAX_CROSS_ROOTS = 40;
const MAX_CROSS_HITS = 15;
const SEARCH_DEPTH = 3;
const PROJECT_MARKERS = new Set([
  ".git",
  "package.json",
  "composer.json",
  "build.gradle",
  "build.gradle.kts",
  "pubspec.yaml",
]);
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
      `No local project matched "${trimmed}". Name the project folder, or set DEVTEAM_SEARCH_ROOTS to the folder that contains it.`,
    );
  }
  throw new Error(
    `Several local projects matched "${trimmed}": ${matches.join(", ")}. Name one folder.`,
  );
}

export async function listLocalProjects(query?: string): Promise<string[]> {
  const found = new Set<string>();
  for (const root of searchRoots()) {
    await collectProjects(root, 0, found);
  }
  const listed = [...found].sort((left, right) => left.localeCompare(right));
  const trimmed = query?.trim() ?? "";
  if (trimmed === "") {
    return listed.slice(0, MAX_PROJECTS);
  }
  const matches = new Set(await findLocalProjects(trimmed));
  return listed.filter((path) => matches.has(path)).slice(0, MAX_PROJECTS);
}

export async function searchAcrossProjects(
  roots: string[] | undefined,
  pattern: string,
  glob?: string,
): Promise<
  Array<{
    root: string;
    count: number;
    hits: Array<{ path: string; lineNumber: number; line: string }>;
  }>
> {
  const resolved =
    roots !== undefined && roots.length > 0
      ? await Promise.all(roots.map((root) => resolveLocalProject(root)))
      : await listLocalProjects();
  const unique = [...new Set(resolved)].slice(0, MAX_CROSS_ROOTS);
  const results: Array<{
    root: string;
    count: number;
    hits: Array<{ path: string; lineNumber: number; line: string }>;
  }> = [];
  for (const root of unique) {
    const hits = (await searchLocalProject(root, pattern, glob)).slice(
      0,
      MAX_CROSS_HITS,
    );
    if (hits.length === 0) {
      continue;
    }
    results.push({ root, count: hits.length, hits });
  }
  return results;
}

async function collectProjects(
  dir: string,
  depth: number,
  found: Set<string>,
): Promise<void> {
  if (found.size >= MAX_PROJECTS || depth > SEARCH_DEPTH) {
    return;
  }
  if (depth > 0 && (await isProjectDir(dir))) {
    try {
      found.add(await openRepoRoot(dir));
    } catch {
      // Skip folders the agent is not allowed to open.
    }
    return;
  }
  if (depth === 0 && (await isProjectDir(dir))) {
    try {
      found.add(await openRepoRoot(dir));
    } catch {
      // Skip folders the agent is not allowed to open.
    }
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
    await collectProjects(join(dir, entry.name), depth + 1, found);
    if (found.size >= MAX_PROJECTS) {
      return;
    }
  }
}

async function isProjectDir(dir: string): Promise<boolean> {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return false;
  }
  for (const entry of entries) {
    if (PROJECT_MARKERS.has(entry.name) || entry.name.endsWith(".xcodeproj")) {
      return true;
    }
  }
  return false;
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
  const home = homedir();
  const roots: string[] = [];
  for (const name of [
    "Desktop",
    "Documents",
    "Projects",
    "Developer",
    "dev",
    "src",
    "code",
    "work",
  ]) {
    const path = join(home, name);
    if (existsSync(path) && !roots.includes(path)) {
      roots.push(path);
    }
  }
  const extra = process.env.DEVTEAM_SEARCH_ROOTS;
  if (extra !== undefined && extra.trim() !== "") {
    for (const part of extra.split(delimiter)) {
      const trimmed = part.trim();
      if (trimmed !== "" && isAbsolute(trimmed) && !roots.includes(trimmed)) {
        roots.push(trimmed);
      }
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

export async function readLocalFile(
  root: string,
  filePath: string,
  line?: number,
  radius = 20,
): Promise<string> {
  const absolute = isAbsolute(filePath) ? resolve(filePath) : resolve(root, filePath);
  const rel = relative(root, absolute);
  if (rel.startsWith("..") || rel === "") {
    throw new Error("File path must stay inside the local project.");
  }
  const fsPath = `/${rel.split("\\").join("/")}`;
  if (line === undefined) {
    try {
      const content = await diskFs(root).read(fsPath);
      if (typeof content !== "string") {
        throw new Error(`File is not text: ${fsPath}`);
      }
      return content;
    } catch (error) {
      if (error instanceof Error && error.message.startsWith("file too large:")) {
        throw new Error(
          `File is too large: ${fsPath}. Pass line from the search hit to read a window.`,
        );
      }
      throw error;
    }
  }
  const visible = await diskFs(root).stat(fsPath);
  if (visible.kind !== "file") {
    throw new Error(`File is not readable: ${fsPath}`);
  }
  const info = await stat(absolute);
  if (info.size > 4_000_000) {
    throw new Error(`File is too large to window: ${fsPath}`);
  }
  const content = await readFile(absolute, "utf8");
  if (content.includes("\0")) {
    throw new Error(`File is not text: ${fsPath}`);
  }
  const lines = content.split(/\r?\n/);
  const start = Math.max(1, line - radius);
  const end = Math.min(lines.length, line + radius);
  return lines
    .slice(start - 1, end)
    .map((text, index) => `${start + index}: ${text}`)
    .join("\n");
}
