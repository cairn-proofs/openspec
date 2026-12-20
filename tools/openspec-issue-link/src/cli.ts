#!/usr/bin/env -S npx tsx
// Copyright 2026 Always August, LLC. All rights reserved.

// Link a GitHub issue to the name of its OpenSpec change.
//
// Two records are kept in step: the value of one GitHub issue field on the
// issue (the change name), and an `x-github-issue` key in the change's
// openspec/changes/<change>/.openspec.yaml (the issue as owner/repo#number).
//
// <issue> is a number, owner/repo#number or an issue URL. A number belongs to
// --repo, or to the repository of the checkout's 'origin' remote.
//
//   openspec-issue-link get 123
//   openspec-issue-link set 123 add-element-validation
//   openspec-issue-link set cairn-proofs/oscal-bindings-go#45 add-element-validation
//   openspec-issue-link get https://github.com/cairn-proofs/oscal-bindings-go/issues/45
//   openspec-issue-link set 123 add-element-validation --no-file
//   openspec-issue-link issue add-element-validation     # change -> owner/repo#number (local file)
//   openspec-issue-link get 123                          # issue -> change name (GitHub field)
//   openspec-issue-link sync --issue 123                 # fill the file from the field
//   openspec-issue-link sync --change add-element-validation   # fill the field from the file
//
// The token comes from GH_TOKEN, GITHUB_TOKEN or the active `gh` login, and needs push access to the
// repository.

import { execFile } from "node:child_process";
import { resolve } from "node:path";
import { parseArgs, promisify } from "node:util";
import { Octokit } from "@octokit/core";
import { IssueField, LinkError, type Request } from "./issue-field.ts";
import { formatIssueRef, parseIssueRef, resolveRepo } from "./issue-ref.ts";
import { changeForIssue, issueForChange } from "./lookup.ts";
import { resolveToken } from "./token.ts";
import { syncFromChange, syncFromIssue, type SyncResult } from "./sync.ts";
import { ISSUE_KEY, listChanges, openspecYamlPath, validateChangeName, writeIssueKey, type ListChanges } from "./openspec-change.ts";

export const DEFAULT_FIELD_ID = 51495396;
const USAGE = `usage: openspec-issue-link [--repo owner/name] [--root dir] [--field-id n] get <issue>
       openspec-issue-link [--repo owner/name] [--root dir] [--field-id n] set <issue> <change> [--no-file]
       openspec-issue-link [--root dir] issue <change>
       openspec-issue-link [--repo owner/name] [--root dir] [--field-id n] sync (--issue <issue> | --change <change>)`;

const REMOTE = /github\.com[:/](?<slug>[^/\s]+\/[^/\s]+?)(?:\.git)?\/?$/;

async function originSlug(root: string): Promise<string> {
  try {
    const { stdout } = await promisify(execFile)("git", ["-C", root, "remote", "get-url", "origin"]);
    const slug = REMOTE.exec(stdout.trim())?.groups?.["slug"];
    if (slug) return slug;
  } catch {
    // fall through to the error below
  }
  throw new LinkError("cannot derive the GitHub repository from 'origin'; pass --repo owner/name");
}

function octokitRequest(): Request {
  let octokit: Octokit | undefined;
  return async (route, params) => {
    octokit ??= new Octokit({ auth: await resolveToken() });
    return octokit.request(route, params);
  };
}

export interface Dependencies {
  request?: Request;
  list?: ListChanges;
  stdout?: (line: string) => void;
  stderr?: (line: string) => void;
}

/** Runs the command and returns the process exit code. */
export async function run(argv: string[], deps: Dependencies = {}): Promise<number> {
  const out = deps.stdout ?? ((line: string) => console.log(line));
  const err = deps.stderr ?? ((line: string) => console.error(line));
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      repo: { type: "string" },
      root: { type: "string" },
      "field-id": { type: "string" },
      issue: { type: "string" },
      change: { type: "string" },
      "no-file": { type: "boolean", default: false },
    },
  });
  const [command, issueText, change, ...extra] = positionals;
  const wellFormed =
    (command === "issue" && issueText !== undefined && change === undefined) ||
    (command === "get" && issueText !== undefined && change === undefined) ||
    (command === "set" && issueText !== undefined && change !== undefined && extra.length === 0) ||
    (command === "sync" && issueText === undefined && (values.issue === undefined) !== (values.change === undefined));
  if (!wellFormed) {
    err(USAGE);
    return 2;
  }
  const root = resolve(values.root ?? process.cwd());
  if (command === "issue") {
    const found = await issueForChange(root, issueText as string, deps.list ?? listChanges);
    if (found === null) {
      err(`change "${issueText}" records no ${ISSUE_KEY}`);
      return 1;
    }
    out(found);
    return 0;
  }
  const fieldId = values["field-id"] ? Number(values["field-id"]) : DEFAULT_FIELD_ID;
  if (!Number.isSafeInteger(fieldId)) throw new LinkError(`invalid --field-id "${values["field-id"]}"`);
  if (command === "sync") {
    const ctx = { request: deps.request ?? octokitRequest(), list: deps.list ?? listChanges, root, fieldId };
    let result: SyncResult;
    if (values.change !== undefined) {
      result = await syncFromChange(ctx, values.change);
    } else {
      const named = parseIssueRef(values.issue as string);
      const repo = await resolveRepo(named, values.repo, () => originSlug(root));
      result = await syncFromIssue(ctx, formatIssueRef(repo, named.number));
    }
    out(
      result.wrote === "none"
        ? `in sync: ${result.issue} <-> ${result.change}`
        : `${result.issue} <-> ${result.change}: wrote the ${result.wrote === "file" ? ISSUE_KEY + " key" : "issue field"}`,
    );
    return 0;
  }
  const ref = parseIssueRef(issueText as string);
  const slug = await resolveRepo(ref, values.repo, () => originSlug(root));
  const issue = ref.number;

  if (command === "get") {
    const value = await changeForIssue(deps.request ?? octokitRequest(), formatIssueRef(slug, issue), fieldId);
    if (value === null) {
      err(`field ${fieldId} is not set on ${slug}#${issue}`);
      return 1;
    }
    out(String(value));
    return 0;
  }

  validateChangeName(change as string);
  // Resolve the file before any remote write so the two records cannot diverge.
  const path = values["no-file"] ? undefined : await openspecYamlPath(root, change as string, deps.list ?? listChanges);
  await new IssueField(deps.request ?? octokitRequest(), slug, fieldId).set(issue, change as string);
  out(`${slug}#${issue}: field ${fieldId} = ${change}`);
  if (path) {
    const issueRef = formatIssueRef(slug, issue);
    await writeIssueKey(path, issueRef);
    out(`${path}: ${ISSUE_KEY}: ${issueRef}`);
  }
  return 0;
}

if (import.meta.main) {
  run(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (error: unknown) => {
      console.error(`error: ${error instanceof Error ? error.message : String(error)}`);
      process.exit(error instanceof LinkError ? 2 : 70);
    },
  );
}
