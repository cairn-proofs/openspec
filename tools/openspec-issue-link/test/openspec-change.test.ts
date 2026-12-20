// Copyright 2026 Always August, LLC. All rights reserved.

import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { parse } from "yaml";
import { LinkError } from "../src/issue-field.ts";
import { openspecYamlPath, validateChangeName, withIssueKey, writeIssueKey } from "../src/openspec-change.ts";

const REF = "cairn-proofs/x#5";

test("withIssueKey appends the key, double-quoted, when absent", () => {
  assert.equal(
    withIssueKey("schema: spec-driven\ncreated: 2026-11-12\n", REF),
    'schema: spec-driven\ncreated: 2026-11-12\nx-github-issue: "cairn-proofs/x#5"\n',
  );
});

test("withIssueKey handles a missing trailing newline and an empty file", () => {
  assert.equal(withIssueKey("schema: a", REF), 'schema: a\nx-github-issue: "cairn-proofs/x#5"\n');
  assert.equal(withIssueKey("", REF), 'x-github-issue: "cairn-proofs/x#5"\n');
});

test("withIssueKey replaces in place and keeps comments", () => {
  assert.equal(
    withIssueKey("# note\nx-github-issue: 1\nschema: a\n", REF),
    '# note\nx-github-issue: "cairn-proofs/x#5"\nschema: a\n',
  );
});

test("withIssueKey is idempotent, and leaves an equal unquoted value untouched", () => {
  const once = withIssueKey("schema: a\n", REF);
  assert.equal(withIssueKey(once, REF), once);
  const plain = "schema: a\nx-github-issue: cairn-proofs/x#5\n";
  assert.equal(withIssueKey(plain, REF), plain);
});

test("the stored value reads back as the exact slug", () => {
  assert.equal(parse(withIssueKey("schema: a\n", REF))["x-github-issue"], REF);
});

test("withIssueKey rejects invalid YAML", () => {
  assert.throws(() => withIssueKey("a: [1,\nb: }", REF), LinkError);
});

test("change names that could escape the changes directory are rejected", () => {
  for (const bad of ["../x", "a/b", "A", "", "-a", "a--b"]) {
    assert.throws(() => validateChangeName(bad), LinkError, bad);
  }
});

test("openspecYamlPath resolves under the root the CLI reports", async () => {
  const list = async () => ({ root: "/p", names: ["add-x"] });
  assert.equal(await openspecYamlPath("/anywhere", "add-x", list), "/p/openspec/changes/add-x/.openspec.yaml");
});

test("openspecYamlPath rejects a change that is not active", async () => {
  const list = async () => ({ root: "/p", names: ["other"] });
  await assert.rejects(openspecYamlPath("/anywhere", "add-x", list), /not an active OpenSpec change/);
});

test("writeIssueKey edits the file, and fails on a missing one", async () => {
  const dir = await mkdtemp(join(tmpdir(), "oil-"));
  const file = join(dir, "c", ".openspec.yaml");
  await mkdir(join(dir, "c"));
  await writeFile(file, "schema: spec-driven\n");
  await writeIssueKey(file, "cairn-proofs/x#12");
  assert.equal(await readFile(file, "utf8"), 'schema: spec-driven\nx-github-issue: "cairn-proofs/x#12"\n');
  await assert.rejects(writeIssueKey(join(dir, "none.yaml"), REF), LinkError);
});
