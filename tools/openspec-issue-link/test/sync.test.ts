// Copyright 2026 Always August, LLC. All rights reserved.

import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { run } from "../src/cli.ts";
import { LinkError, type Request } from "../src/issue-field.ts";
import { syncFromChange, syncFromIssue } from "../src/sync.ts";

const FIELD = 51495396;

/** A fake GitHub that remembers the field value of one issue. */
function github(initial: string | null) {
  const state = { value: initial, posts: 0 };
  const request: Request = async (route, params) => {
    if (route.startsWith("POST")) {
      state.posts += 1;
      state.value = (params["issue_field_values"] as { value: string }[])[0]?.value ?? null;
      return { data: {} };
    }
    return { data: state.value === null ? [] : [{ issue_field_id: FIELD, value: state.value }] };
  };
  return { state, request };
}

async function project(yaml: string) {
  const root = await mkdtemp(join(tmpdir(), "oil-sync-"));
  const file = join(root, "openspec", "changes", "add-x", ".openspec.yaml");
  await mkdir(join(root, "openspec", "changes", "add-x"), { recursive: true });
  await writeFile(file, yaml);
  return { root, file, list: async () => ({ root, names: ["add-x"] }) };
}

const ISSUE = "cairn-proofs/x#5";
const KEYED = 'schema: a\nx-github-issue: "cairn-proofs/x#5"\n';

test("syncFromIssue writes the file when the change records no issue", async () => {
  const p = await project("schema: a\n");
  const g = github("add-x");
  const result = await syncFromIssue({ request: g.request, list: p.list, root: p.root, fieldId: FIELD }, ISSUE);
  assert.deepEqual(result, { issue: ISSUE, change: "add-x", wrote: "file" });
  assert.equal(await readFile(p.file, "utf8"), KEYED);
  assert.equal(g.state.posts, 0);
});

test("syncFromIssue reports in sync and changes nothing when both agree", async () => {
  const p = await project(KEYED);
  const result = await syncFromIssue({ request: github("add-x").request, list: p.list, root: p.root, fieldId: FIELD }, ISSUE);
  assert.equal(result.wrote, "none");
  assert.equal(await readFile(p.file, "utf8"), KEYED);
});

test("syncFromIssue refuses to overwrite a different issue in the file", async () => {
  const p = await project('x-github-issue: "cairn-proofs/x#9"\n');
  await assert.rejects(
    syncFromIssue({ request: github("add-x").request, list: p.list, root: p.root, fieldId: FIELD }, ISSUE),
    /conflict.*cairn-proofs\/x#9/,
  );
  assert.equal(await readFile(p.file, "utf8"), 'x-github-issue: "cairn-proofs/x#9"\n');
});

test("syncFromIssue fails when the issue field is unset, or names an inactive change", async () => {
  const p = await project("schema: a\n");
  const ctx = { list: p.list, root: p.root, fieldId: FIELD };
  await assert.rejects(syncFromIssue({ ...ctx, request: github(null).request }, ISSUE), /no OpenSpec change recorded/);
  await assert.rejects(syncFromIssue({ ...ctx, request: github("other").request }, ISSUE), /not an active OpenSpec change/);
});

test("syncFromChange sets the field when it is unset", async () => {
  const p = await project(KEYED);
  const g = github(null);
  const result = await syncFromChange({ request: g.request, list: p.list, root: p.root, fieldId: FIELD }, "add-x");
  assert.deepEqual(result, { issue: ISSUE, change: "add-x", wrote: "field" });
  assert.equal(g.state.value, "add-x");
});

test("syncFromChange reports in sync, and never overwrites a different field value", async () => {
  const p = await project(KEYED);
  const ctx = { list: p.list, root: p.root, fieldId: FIELD };
  const same = github("add-x");
  assert.equal((await syncFromChange({ ...ctx, request: same.request }, "add-x")).wrote, "none");
  assert.equal(same.state.posts, 0);
  const other = github("other-change");
  await assert.rejects(syncFromChange({ ...ctx, request: other.request }, "add-x"), /conflict.*other-change/);
  assert.equal(other.state.value, "other-change");
});

test("syncFromChange fails when the change records no issue, before any GitHub call", async () => {
  const p = await project("schema: a\n");
  const g = github(null);
  await assert.rejects(syncFromChange({ request: g.request, list: p.list, root: p.root, fieldId: FIELD }, "add-x"), LinkError);
  assert.equal(g.state.posts, 0);
});

test("CLI: sync takes exactly one of --issue and --change", async () => {
  const p = await project(KEYED);
  const g = github("add-x");
  const lines: string[] = [];
  const errors: string[] = [];
  const io = { request: g.request, list: p.list, stdout: (l: string) => lines.push(l), stderr: (l: string) => errors.push(l) };
  assert.equal(await run(["--root", p.root, "sync"], io), 2);
  assert.equal(await run(["--root", p.root, "sync", "--issue", "5", "--change", "add-x"], io), 2);
  assert.equal(await run(["--root", p.root, "sync", "x"], io), 2);
  assert.equal(await run(["--repo", "cairn-proofs/x", "--root", p.root, "sync", "--issue", "5"], io), 0);
  assert.deepEqual(lines, ["in sync: cairn-proofs/x#5 <-> add-x"]);
});

test("CLI: sync --change fills the field from the file", async () => {
  const p = await project(KEYED);
  const g = github(null);
  const lines: string[] = [];
  assert.equal(await run(["--root", p.root, "sync", "--change", "add-x"], { request: g.request, list: p.list, stdout: (l) => lines.push(l) }), 0);
  assert.equal(g.state.value, "add-x");
  assert.match(lines[0] ?? "", /wrote the issue field/);
});
