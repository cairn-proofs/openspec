// Copyright 2026 Always August, LLC. All rights reserved.

import assert from "node:assert/strict";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { LinkError, type Request } from "../src/issue-field.ts";
import { changeForIssue, issueForChange } from "../src/lookup.ts";

async function project(yaml: string | null) {
  const root = await mkdtemp(join(tmpdir(), "oil-lookup-"));
  if (yaml !== null) {
    await mkdir(join(root, "openspec", "changes", "add-x"), { recursive: true });
    await writeFile(join(root, "openspec", "changes", "add-x", ".openspec.yaml"), yaml);
  }
  return async () => ({ root, names: ["add-x"] });
}

test("issueForChange returns the recorded slug", async () => {
  const list = await project('schema: a\nx-github-issue: "cairn-proofs/x#5"\n');
  assert.equal(await issueForChange("/ignored", "add-x", list), "cairn-proofs/x#5");
});

test("issueForChange accepts an unquoted slug or a URL and returns the slug", async () => {
  assert.equal(await issueForChange("/", "add-x", await project("x-github-issue: cairn-proofs/x#5\n")), "cairn-proofs/x#5");
  assert.equal(
    await issueForChange("/", "add-x", await project("x-github-issue: https://github.com/cairn-proofs/x/issues/5\n")),
    "cairn-proofs/x#5",
  );
});

test("issueForChange returns null when the change records no issue", async () => {
  assert.equal(await issueForChange("/", "add-x", await project("schema: a\n")), null);
});

test("issueForChange rejects a value without a repository, and a non-scalar value", async () => {
  await assert.rejects(issueForChange("/", "add-x", await project("x-github-issue: 5\n")), LinkError);
  await assert.rejects(issueForChange("/", "add-x", await project("x-github-issue: [1]\n")), LinkError);
});

test("issueForChange rejects a change that is not active", async () => {
  await assert.rejects(issueForChange("/", "other", await project("schema: a\n")), /not an active OpenSpec change/);
});

test("changeForIssue returns the field value as a string, or null", async () => {
  const request = (data: unknown): Request => async () => ({ data });
  assert.equal(await changeForIssue(request([{ issue_field_id: 1, value: "add-x" }]), "o/r#5", 1), "add-x");
  assert.equal(await changeForIssue(request([]), "o/r#5", 1), null);
});

test("changeForIssue needs a slug", async () => {
  await assert.rejects(changeForIssue(async () => ({ data: [] }), "5", 1), LinkError);
});
