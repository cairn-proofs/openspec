// Copyright 2026 Always August, LLC. All rights reserved.

import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { LinkError } from "./issue-field.ts";

/** The output of `gh auth token`, or null when gh is missing or not logged in. */
export async function ghAuthToken(): Promise<string | null> {
  try {
    const { stdout } = await promisify(execFile)("gh", ["auth", "token"]);
    return stdout.trim() || null;
  } catch {
    return null;
  }
}

/**
 * The GitHub token: GH_TOKEN, then GITHUB_TOKEN, then the active `gh` login.
 * An environment variable wins, so a CI job or a shell can pick the identity.
 */
export async function resolveToken(
  env: NodeJS.ProcessEnv = process.env,
  gh: () => Promise<string | null> = ghAuthToken,
): Promise<string> {
  const token = env["GH_TOKEN"] || env["GITHUB_TOKEN"] || (await gh());
  if (!token) throw new LinkError("no GitHub token: set GH_TOKEN or GITHUB_TOKEN, or run `gh auth login`");
  return token;
}
