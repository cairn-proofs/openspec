// Copyright 2026 Always August, LLC. All rights reserved.

// Find an OpenSpec change through the openspec CLI and record its GitHub issue.

import { execFile } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { parseDocument, Scalar } from "yaml";
import { LinkError } from "./issue-field.ts";

/** The key written to a change's .openspec.yaml. The name is not final. */
export const ISSUE_KEY = "x-github-issue";

const CHANGE_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const run = promisify(execFile);

export interface ActiveChanges {
  /** The directory that holds `openspec/`, as resolved by the openspec CLI. */
  root: string;
  names: string[];
}

/** Lists the active (not archived) changes. A test replaces this. */
export type ListChanges = (cwd: string) => Promise<ActiveChanges>;

export const listChanges: ListChanges = async (cwd) => {
  let stdout: string;
  try {
    ({ stdout } = await run("openspec", ["list", "--json"], { cwd }));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      throw new LinkError("the openspec CLI is not on PATH");
    }
    throw new LinkError(`openspec list --json failed in ${cwd}: ${(error as Error).message}`);
  }
  const parsed = JSON.parse(stdout) as { changes: { name: string }[]; root: { path: string } };
  return { root: parsed.root.path, names: parsed.changes.map((c) => c.name) };
};

export function validateChangeName(name: string): string {
  if (!CHANGE_NAME.test(name)) {
    throw new LinkError(`invalid change name "${name}": use lowercase letters, digits and hyphens`);
  }
  return name;
}

/** The .openspec.yaml path of an active change; throws when the change is not active. */
export async function openspecYamlPath(cwd: string, change: string, list: ListChanges = listChanges): Promise<string> {
  validateChangeName(change);
  const { root, names } = await list(cwd);
  if (!names.includes(change)) {
    throw new LinkError(`"${change}" is not an active OpenSpec change in ${root} (active: ${names.join(", ") || "none"})`);
  }
  return join(root, "openspec", "changes", change, ".openspec.yaml");
}

/**
 * The YAML text with the issue key set to `issue` (`owner/repo#number`). The
 * value is double-quoted so that a hand edit such as `o/r #1` cannot turn the
 * number into a YAML comment. Comments and other keys are kept; text that
 * already holds the value is returned unchanged.
 */
export function withIssueKey(text: string, issue: string): string {
  const doc = parseDocument(text);
  if (doc.errors.length > 0) {
    throw new LinkError(`.openspec.yaml is not valid YAML: ${doc.errors[0]?.message}`);
  }
  if (doc.get(ISSUE_KEY) === issue) return text;
  const value = new Scalar(issue);
  value.type = Scalar.QUOTE_DOUBLE;
  doc.set(ISSUE_KEY, value);
  return String(doc);
}

/** The raw value of the issue key in the file, or null when the key is absent. */
export async function readIssueKey(path: string): Promise<unknown> {
  let text: string;
  try {
    text = await readFile(path, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      throw new LinkError(`${path} does not exist`);
    }
    throw error;
  }
  const doc = parseDocument(text);
  if (doc.errors.length > 0) {
    throw new LinkError(`${path} is not valid YAML: ${doc.errors[0]?.message}`);
  }
  return doc.get(ISSUE_KEY) ?? null;
}

/** Set the issue key in an existing file; leaves the file untouched when it is already correct. */
export async function writeIssueKey(path: string, issue: string): Promise<void> {
  let text: string;
  try {
    text = await readFile(path, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      throw new LinkError(`${path} does not exist`);
    }
    throw error;
  }
  const next = withIssueKey(text, issue);
  if (next !== text) {
    await writeFile(path, next, "utf8");
  }
}
