// Copyright 2026 Always August, LLC. All rights reserved.

import { IssueField, LinkError, type Request } from "./issue-field.ts";
import { formatIssueRef, parseIssueRef } from "./issue-ref.ts";
import { listChanges, openspecYamlPath, readIssueKey, type ListChanges } from "./openspec-change.ts";

/**
 * The issue (`owner/repo#number`) recorded for an active change in its
 * .openspec.yaml, or null when the change records none. Reads local files
 * only; makes no GitHub call.
 */
export async function issueForChange(cwd: string, change: string, list: ListChanges = listChanges): Promise<string | null> {
  const path = await openspecYamlPath(cwd, change, list);
  const raw = await readIssueKey(path);
  if (raw === null) return null;
  const ref = typeof raw === "string" || typeof raw === "number" ? parseIssueRef(String(raw)) : null;
  if (ref === null || ref.slug === null) {
    throw new LinkError(`${path}: ${JSON.stringify(raw)} is not an owner/repo#number issue`);
  }
  return formatIssueRef(ref.slug, ref.number);
}

/**
 * The OpenSpec change name stored in the issue field of an issue
 * (`owner/repo#number`), or null when the field is unset. Calls GitHub.
 */
export async function changeForIssue(request: Request, issue: string, fieldId: number): Promise<string | null> {
  const ref = parseIssueRef(issue);
  if (ref.slug === null) throw new LinkError(`"${issue}" does not name a repository; use owner/repo#number`);
  const value = await new IssueField(request, ref.slug, fieldId).get(ref.number);
  return value === null ? null : String(value);
}
