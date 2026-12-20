// Copyright 2026 Always August, LLC. All rights reserved.

import { IssueField, LinkError, type Request } from "./issue-field.ts";
import { parseIssueRef } from "./issue-ref.ts";
import { changeForIssue, issueForChange } from "./lookup.ts";
import { openspecYamlPath, writeIssueKey, type ListChanges } from "./openspec-change.ts";

export interface SyncContext {
  request: Request;
  list: ListChanges;
  /** The project directory, from which OpenSpec resolves changes. */
  root: string;
  fieldId: number;
}

export interface SyncResult {
  /** `owner/repo#number` */
  issue: string;
  change: string;
  /** Which record was written; "none" when both already agreed. */
  wrote: "file" | "field" | "none";
}

const sameIssue = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/**
 * Fill in the missing record from the issue field: read the change name from
 * the issue, then record the issue in that change's .openspec.yaml. Never
 * overwrites a value that differs.
 */
export async function syncFromIssue(ctx: SyncContext, issue: string): Promise<SyncResult> {
  const change = await changeForIssue(ctx.request, issue, ctx.fieldId);
  if (change === null) {
    throw new LinkError(`${issue} has no OpenSpec change recorded in field ${ctx.fieldId}; use set <issue> <change>`);
  }
  const path = await openspecYamlPath(ctx.root, change, ctx.list);
  const recorded = await issueForChange(ctx.root, change, ctx.list);
  if (recorded === null) {
    await writeIssueKey(path, issue);
    return { issue, change, wrote: "file" };
  }
  if (!sameIssue(recorded, issue)) {
    throw new LinkError(`conflict: ${issue} names change "${change}", but that change records ${recorded}; resolve with set`);
  }
  return { issue, change, wrote: "none" };
}

/**
 * Fill in the missing record from .openspec.yaml: read the issue recorded for
 * the change, then set the change name in the issue field. Never overwrites a
 * value that differs.
 */
export async function syncFromChange(ctx: SyncContext, change: string): Promise<SyncResult> {
  const issue = await issueForChange(ctx.root, change, ctx.list);
  if (issue === null) {
    throw new LinkError(`change "${change}" records no issue; use set <issue> <change>`);
  }
  const ref = parseIssueRef(issue);
  const field = new IssueField(ctx.request, ref.slug as string, ctx.fieldId);
  const stored = await field.get(ref.number);
  if (stored === null) {
    await field.set(ref.number, change);
    return { issue, change, wrote: "field" };
  }
  if (String(stored) !== change) {
    throw new LinkError(`conflict: change "${change}" records ${issue}, but that issue names change "${stored}"; resolve with set`);
  }
  return { issue, change, wrote: "none" };
}
