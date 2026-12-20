// Copyright 2026 Always August, LLC. All rights reserved.

import { LinkError } from "./issue-field.ts";

/** An issue named by the operator. `slug` is null for a bare number. */
export interface IssueRef {
  slug: string | null;
  number: number;
}

const NUMBER = /^[1-9][0-9]*$/;
const SLUG = /^(?<slug>[^/\s#]+\/[^/\s#]+)#(?<n>[1-9][0-9]*)$/;
const URL_FORM = /^https:\/\/github\.com\/(?<slug>[^/\s#?]+\/[^/\s#?]+)\/issues\/(?<n>[1-9][0-9]*)\/?(?:[?#]\S*)?$/;

/**
 * Parse an issue given as a bare number (`277`), a slug (`owner/repo#277`) or
 * an issue URL (`https://github.com/owner/repo/issues/277`).
 */
export function parseIssueRef(text: string): IssueRef {
  const input = text.trim();
  if (NUMBER.test(input)) return { slug: null, number: Number(input) };
  const match = SLUG.exec(input) ?? URL_FORM.exec(input);
  if (match?.groups) return { slug: match.groups["slug"] as string, number: Number(match.groups["n"]) };
  throw new LinkError(`invalid issue "${text}": use a number, owner/repo#number or an issue URL`);
}

/** The canonical text of an issue, as stored in .openspec.yaml. */
export function formatIssueRef(slug: string, number: number): string {
  return `${slug}#${number}`;
}

/**
 * The repository an issue belongs to. A slug or URL names it; a bare number
 * takes `--repo`, then `fallback` (the checkout's origin). A named repository
 * that disagrees with `--repo` is an error.
 */
export async function resolveRepo(ref: IssueRef, repoOption: string | undefined, fallback: () => Promise<string>): Promise<string> {
  if (ref.slug === null) return repoOption ?? (await fallback());
  if (repoOption !== undefined && repoOption.toLowerCase() !== ref.slug.toLowerCase()) {
    throw new LinkError(`the issue is in ${ref.slug} but --repo is ${repoOption}`);
  }
  return ref.slug;
}
