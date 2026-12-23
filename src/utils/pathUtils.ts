import * as fs from "node:fs";
import path from "node:path";

export interface NormalizePathOptions {
  caseFolding?: "auto" | "win32-only" | "always" | "never";
  resolveRelative?: boolean;
}

export function normalizeComparablePath(
  pathValue: string | undefined,
  options: NormalizePathOptions = {},
  platform: NodeJS.Platform = process.platform,
): string | undefined {
  const trimmed = pathValue?.trim() ?? "";
  if (!trimmed) {
    return undefined;
  }

  const { caseFolding = "auto", resolveRelative = false } = options;

  let normalized: string;

  if (resolveRelative) {
    const hasDrivePrefix = /^[a-zA-Z]:[/\\]/.test(trimmed);
    const hasUncPrefix = /^[/\\]{2}/.test(trimmed);
    const withoutTrailingSlash = trimmed.replace(/[\\/]+$/, "");
    const absolutePath =
      hasDrivePrefix || hasUncPrefix || withoutTrailingSlash.startsWith("/")
        ? withoutTrailingSlash
        : platform === "win32"
          ? path.win32.resolve(withoutTrailingSlash)
          : path.posix.resolve(withoutTrailingSlash);
    normalized = absolutePath.replace(/\\/g, "/");
  } else {
    normalized = trimmed.replace(/\\/g, "/");
  }

  while (normalized.length > 1 && normalized.endsWith("/")) {
    normalized = normalized.slice(0, -1);
  }

  const shouldFold =
    caseFolding === "always" ||
    (caseFolding === "auto" &&
      (platform === "win32" || platform === "darwin")) ||
    (caseFolding === "win32-only" && platform === "win32");

  if (shouldFold) {
    normalized = normalized.toLowerCase();
  }

  return normalized;
}

/**
 * Host-independent check for Windows absolute paths (drive-letter and UNC).
 * Unlike Node's `path.isAbsolute()`, this works correctly on macOS/Linux hosts.
 */
export function isWindowsAbsolutePath(filePath: string): boolean {
  return /^[a-zA-Z]:[/\\]/.test(filePath) || /^[/\\]{2}/.test(filePath);
}

export interface CanonicalizeWorkspacePathOptions {
  platform?: NodeJS.Platform;
  realpath?: (input: string) => string;
}

/**
 * Resolves a workspace path to the filesystem's canonical casing on Windows.
 *
 * OpenCode Native keys its `tabs.json` tab groups by the raw
 * `std::env::current_dir()` string. VS Code workspace URIs can preserve a
 * lowercase drive letter (e.g. `d:\repo`), while Windows terminals report the
 * canonical casing (`D:\repo`), splitting the same directory into two tab
 * buckets. Canonicalizing here keeps the pty cwd consistent with the terminal.
 */
export function canonicalizeWorkspacePath(
  pathValue: string,
  options: CanonicalizeWorkspacePathOptions = {},
): string {
  const { platform = process.platform } = options;
  if (!pathValue || platform !== "win32") {
    return pathValue;
  }

  const realpath =
    options.realpath ??
    ((input: string) => fs.realpathSync.native(input));
  try {
    return realpath(pathValue);
  } catch {
    return /^[a-z]:/.test(pathValue)
      ? `${pathValue[0].toUpperCase()}${pathValue.slice(1)}`
      : pathValue;
  }
}
