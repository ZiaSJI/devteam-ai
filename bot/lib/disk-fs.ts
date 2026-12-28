import { lstat, readdir, readFile, realpath } from "node:fs/promises";
import { homedir } from "node:os";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import {
  FileNotFoundError,
  InvalidGrepPatternError,
  ReadOnlyMountError,
  type DirEntry,
  type FileInfo,
  type FileSystem,
  type GrepQuery,
  type GrepResult,
  type GlobOptions,
  type ListOptions,
} from "@grok/agent-sdk";

const MAX_READ_BYTES = 1_000_000;
const MAX_GREP_BYTES = 4_000_000;
const SKIP_DIRS = new Set([
  ".git",
  ".hg",
  ".svn",
  ".next",
  ".turbo",
  ".cache",
  ".agent-serve",
  "node_modules",
  "dist",
  "build",
  "coverage",
]);

/** Resolve `DEVTEAM_REPO` to a real directory the agent may read. */
export function resolveRepoRoot(raw: string | undefined): string | null {
  if (raw === undefined || raw.trim() === "") {
    return null;
  }
  const trimmed = raw.trim();
  if (!isAbsolute(trimmed)) {
    throw new Error("DEVTEAM_REPO must be an absolute path.");
  }
  return trimmed;
}

export async function openRepoRoot(raw: string): Promise<string> {
  const real = await realpath(raw);
  const info = await lstat(real);
  if (!info.isDirectory()) {
    throw new Error("Project path must be a directory.");
  }
  const home = await realpath(homedir());
  const blocked = new Set(["/", "/Users", "/System", "/etc", "/private", "/var", home]);
  if (blocked.has(real)) {
    throw new Error(
      "Project path cannot be the home directory or a system directory.",
    );
  }
  return real;
}

/** Read-only view of one directory. Writes always fail. */
export function diskFs(root: string): FileSystem {
  return {
    async *list(prefix?: string, options?: ListOptions) {
      const files = await collectFiles(root);
      const scope = normalizeFsPath(prefix);
      const matched = files.filter((entry) => underPrefix(entry.path, scope));
      const collapsed = collapse(matched, scope, options?.maxDepth);
      const limited =
        options?.limit === undefined ? collapsed : collapsed.slice(0, options.limit);
      for (const entry of limited) {
        if (options?.excludes && excluded(entry.path, options.excludes)) {
          continue;
        }
        yield entry;
      }
    },
    async stat(path: string): Promise<FileInfo> {
      const fsPath = normalizeFsPath(path);
      const disk = toDisk(root, fsPath);
      const info = await safeLstat(disk);
      if (info?.isFile()) {
        return { kind: "file" };
      }
      if (info?.isDirectory()) {
        return { kind: "directory" };
      }
      const files = await collectFiles(root);
      if (files.some((entry) => underPrefix(entry.path, fsPath))) {
        return { kind: "directory" };
      }
      return { kind: "missing" };
    },
    async *glob(pattern: string, dir?: string, options?: GlobOptions) {
      const scope = normalizeFsPath(dir);
      const files = await collectFiles(root);
      const matched = files.filter(
        (entry) =>
          underPrefix(entry.path, scope) &&
          globMatch(relativePath(scope, entry.path), pattern),
      );
      const limited =
        options?.limit === undefined ? matched : matched.slice(0, options.limit);
      for (const entry of limited) {
        yield entry;
      }
    },
    async read(path: string) {
      const fsPath = normalizeFsPath(path);
      const disk = await readableFile(root, fsPath);
      if (!disk) {
        throw new FileNotFoundError(fsPath);
      }
      const bytes = await readInside(root, disk, fsPath);
      if (bytes.byteLength > MAX_READ_BYTES) {
        throw new Error(`file too large: ${fsPath}`);
      }
      if (bytes.includes(0)) {
        return new Uint8Array(bytes);
      }
      return bytes.toString("utf8");
    },
    async *grep(query: GrepQuery) {
      let regex: RegExp;
      try {
        regex = new RegExp(query.pattern, query.caseInsensitive ? "i" : "");
      } catch {
        throw new InvalidGrepPatternError(query.pattern, query.path ?? "/");
      }
      const scope = normalizeFsPath(query.path);
      const files = await collectFiles(root);
      const hits: GrepResult[] = [];
      for (const entry of files) {
        if (!underPrefix(entry.path, scope) && entry.path !== scope) {
          continue;
        }
        if (query.glob && !globMatch(basename(entry.path), query.glob) && !globMatch(relativePath(scope, entry.path), query.glob)) {
          continue;
        }
        if (query.excludes && excluded(entry.path, query.excludes)) {
          continue;
        }
        const disk = await readableFile(root, entry.path);
        if (!disk) {
          continue;
        }
        const bytes = await readInside(root, disk, entry.path);
        if (bytes.byteLength > MAX_GREP_BYTES || bytes.includes(0)) {
          continue;
        }
        const lines = bytes.toString("utf8").split(/\r?\n/);
        for (let index = 0; index < lines.length; index += 1) {
          const line = lines[index] ?? "";
          regex.lastIndex = 0;
          if (!regex.test(line)) {
            continue;
          }
          hits.push({ path: entry.path, lineNumber: index + 1, line });
          if (query.maxResults !== undefined && hits.length >= query.maxResults) {
            yield* hits;
            return;
          }
        }
      }
      yield* hits;
    },
    async write(path: string) {
      throw new ReadOnlyMountError(normalizeFsPath(path));
    },
    async delete(path: string) {
      throw new ReadOnlyMountError(normalizeFsPath(path));
    },
  };
}

async function collectFiles(root: string): Promise<DirEntry[]> {
  const files: DirEntry[] = [];
  await walk(root, root, files);
  files.sort((left, right) => left.path.localeCompare(right.path));
  return files;
}

async function walk(root: string, dir: string, files: DirEntry[]): Promise<void> {
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (skipName(entry.name)) {
      continue;
    }
    const disk = join(dir, entry.name);
    const info = await safeLstat(disk);
    if (!info || info.isSymbolicLink()) {
      const real = await safeRealpath(disk);
      if (!real || !inside(root, real)) {
        continue;
      }
      const realInfo = await safeLstat(real);
      if (realInfo?.isDirectory()) {
        await walk(root, real, files);
      } else if (realInfo?.isFile() && !skipName(entry.name)) {
        files.push({ path: toFsPath(root, disk), size: realInfo.size });
      }
      continue;
    }
    if (info.isDirectory()) {
      await walk(root, disk, files);
      continue;
    }
    if (info.isFile()) {
      files.push({ path: toFsPath(root, disk), size: info.size });
    }
  }
}

async function readableFile(root: string, fsPath: string): Promise<string | null> {
  const disk = toDisk(root, fsPath);
  const info = await safeLstat(disk);
  if (!info) {
    return null;
  }
  const real = info.isSymbolicLink() ? await safeRealpath(disk) : disk;
  if (!real || !inside(root, real)) {
    return null;
  }
  const realInfo = await safeLstat(real);
  if (!realInfo?.isFile() || skipName(basename(fsPath))) {
    return null;
  }
  return real;
}

function toDisk(root: string, fsPath: string): string {
  const rel = fsPath === "/" ? "" : fsPath.slice(1);
  const disk = resolve(root, rel);
  if (!inside(root, disk)) {
    throw new FileNotFoundError(fsPath);
  }
  return disk;
}

function toFsPath(root: string, disk: string): string {
  const rel = relative(root, disk).split(sep).join("/");
  return rel === "" ? "/" : `/${rel}`;
}

function inside(root: string, disk: string): boolean {
  return disk === root || disk.startsWith(root.endsWith(sep) ? root : root + sep);
}

function normalizeFsPath(input: string | undefined): string {
  const raw = (input ?? "/").replaceAll("\\", "/");
  const parts = raw.split("/").filter((part) => part !== "" && part !== ".");
  if (parts.some((part) => part === "..")) {
    throw new FileNotFoundError(raw.startsWith("/") ? raw : `/${raw}`);
  }
  return parts.length === 0 ? "/" : `/${parts.join("/")}`;
}

function underPrefix(path: string, prefix: string): boolean {
  if (prefix === "/") {
    return path !== "/";
  }
  return path.startsWith(`${prefix}/`);
}

function relativePath(scope: string, path: string): string {
  if (scope === "/") {
    return path.slice(1);
  }
  return path.slice(scope.length + 1);
}

function basename(path: string): string {
  const parts = path.split("/");
  return parts[parts.length - 1] ?? path;
}

function skipName(name: string): boolean {
  if (SKIP_DIRS.has(name)) {
    return true;
  }
  if (name === ".env" || name.startsWith(".env.")) {
    return true;
  }
  return (
    /\.(pem|p12|key|jks|keystore|pepk)$/i.test(name) ||
    name === "id_rsa" ||
    name === "id_ed25519"
  );
}

function excluded(path: string, excludes: readonly string[]): boolean {
  return excludes.some((pattern) => globMatch(path.slice(1), pattern) || globMatch(basename(path), pattern));
}

function collapse(entries: DirEntry[], scope: string, maxDepth: number | undefined): DirEntry[] {
  if (maxDepth === undefined) {
    return entries;
  }
  if (maxDepth < 1) {
    return [];
  }
  const seen = new Map<string, DirEntry>();
  for (const entry of entries) {
    const rel = relativePath(scope, entry.path);
    const parts = rel.split("/");
    if (parts.length <= maxDepth) {
      seen.set(entry.path, entry);
      continue;
    }
    const dir = `${scope === "/" ? "" : scope}/${parts.slice(0, maxDepth).join("/")}`;
    seen.set(dir, { path: dir, kind: "directory" });
  }
  return [...seen.values()].sort((left, right) => left.path.localeCompare(right.path));
}

function globMatch(path: string, pattern: string): boolean {
  return expandBraces(pattern).some((alternative) => matchGlob(path, alternative));
}

function expandBraces(pattern: string): string[] {
  const match = /\{([^{}]+)\}/.exec(pattern);
  if (!match || match.index === undefined) {
    return [pattern];
  }
  const before = pattern.slice(0, match.index);
  const after = pattern.slice(match.index + match[0].length);
  return match[1]!.split(",").flatMap((option) => expandBraces(before + option + after));
}

function matchGlob(path: string, pattern: string): boolean {
  const escaped = pattern
    .replace(/[.+^${}()|[\]\\]/g, "\\$&")
    .replaceAll("**", "\u0000")
    .replaceAll("*", "[^/]*")
    .replaceAll("\u0000", ".*")
    .replaceAll("?", "[^/]");
  return new RegExp(`^${escaped}$`).test(path);
}

async function readInside(root: string, disk: string, fsPath: string) {
  const real = await realpath(disk);
  if (!inside(root, real)) {
    throw new FileNotFoundError(fsPath);
  }
  return readFile(real);
}

async function safeLstat(path: string) {
  try {
    return await lstat(path);
  } catch {
    return null;
  }
}

async function safeRealpath(path: string) {
  try {
    return await realpath(path);
  } catch {
    return null;
  }
}
