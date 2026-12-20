// Copyright 2026 Always August, LLC. All rights reserved.

import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { run } from "../src/cli.ts";
import { LinkError, type Request } from "../src/issue-field.ts";

function setup(fieldValues: unknown[] = []) {
  const calls: string[] = [];
  const request: Request = async (route) => {
    calls.push(route.split(" ")[0] as string);
    return { data: route.startsWith("GET") ? fieldValues : {} };
  };
  const lines: string[] = [];
  const errors: string[] = [];
  return { calls, request, lines, errors, stdout: (l: string) => lines.push(l), stderr: (l: string) => errors.push(l) };
}

async function project(withFile: boolean) {
  const root = await mkdtemp(join(tmpdir(), "oil-cli-"));
  const file = join(root, "openspec", "changes", "add-x", ".openspec.yaml");
  if (withFile) {
    await mkdir(join(root, "openspec", "changes", "add-x"), { recursive: true });
    await writeFile(file, "schema: spec-driven\n");
  }
  return { root, file, list: async () => ({ root, names: ["add-x"] }) };
}

test("set writes the field, then the yaml key", async () => {
  const p = await project(true);
  const s = setup();
  const code = await run(["--repo", "cairn-proofs/x", "--root", p.root, "set", "12", "add-x"], { ...s, list: p.list });
  assert.equal(code, 0);
  assert.deepEqual(s.calls, ["POST"]);
  assert.equal(await readFile(p.file, "utf8"), 'schema: spec-driven\nx-github-issue: "cairn-proofs/x#12"\n');
});

test("set fails before any remote call when the change is not active", async () => {
  const p = await project(true);
  const s = setup();
  await assert.rejects(
    run(["--repo", "cairn-proofs/x", "--root", p.root, "set", "12", "other"], { ...s, list: p.list }),
    LinkError,
  );
  assert.deepEqual(s.calls, []);
});

test("set --no-file skips the yaml and the openspec lookup", async () => {
  const p = await project(false);
  const s = setup();
  const list = async () => {
    throw new Error("openspec must not be called");
  };
  assert.equal(await run(["--repo", "cairn-proofs/x", "--root", p.root, "set", "12", "add-x", "--no-file"], { ...s, list }), 0);
  assert.deepEqual(s.calls, ["POST"]);
});

test("get prints the value, and exits 1 when the field is unset", async () => {
  const p = await project(false);
  const set = setup([{ issue_field_id: 51495396, value: "add-x" }]);
  assert.equal(await run(["--repo", "cairn-proofs/x", "--root", p.root, "get", "12"], set), 0);
  assert.deepEqual(set.lines, ["add-x"]);
  const unset = setup([]);
  assert.equal(await run(["--repo", "cairn-proofs/x", "--root", p.root, "get", "12"], unset), 1);
});

test("bad usage exits 2 and prints usage", async () => {
  const s = setup();
  assert.equal(await run(["--repo", "cairn-proofs/x", "set", "12"], s), 2);
  assert.match(s.errors[0] ?? "", /usage/);
});

test("the issue may be given as a number, a slug or a URL", async () => {
  const p = await project(false);
  for (const form of ["12", "cairn-proofs/x#12", "https://github.com/cairn-proofs/x/issues/12"]) {
    const s = setup([{ issue_field_id: 51495396, value: "add-x" }]);
    assert.equal(await run(["--repo", "cairn-proofs/x", "--root", p.root, "get", form], s), 0, form);
    assert.deepEqual(s.lines, ["add-x"], form);
  }
});

test("a slug or URL needs no --repo and no origin remote", async () => {
  const p = await project(false); // a temp dir that is not a git repository
  const s = setup([{ issue_field_id: 51495396, value: "add-x" }]);
  assert.equal(await run(["--root", p.root, "get", "cairn-proofs/x#12"], s), 0);
});

test("set from a slug writes that slug to the yaml", async () => {
  const p = await project(true);
  const s = setup();
  assert.equal(await run(["--root", p.root, "set", "https://github.com/other-org/y/issues/7", "add-x"], { ...s, list: p.list }), 0);
  assert.equal(await readFile(p.file, "utf8"), 'schema: spec-driven\nx-github-issue: "other-org/y#7"\n');
});

test("a slug that disagrees with --repo is rejected before any remote call", async () => {
  const p = await project(false);
  const s = setup();
  await assert.rejects(run(["--repo", "cairn-proofs/x", "--root", p.root, "get", "other-org/y#7"], s), /--repo/);
  assert.deepEqual(s.calls, []);
});

test("issue <change> prints the recorded slug, and exits 1 when none is recorded", async () => {
  const p = await project(true);
  const s = setup();
  assert.equal(await run(["--root", p.root, "issue", "add-x"], { ...s, list: p.list }), 1);
  await run(["--repo", "cairn-proofs/x", "--root", p.root, "set", "12", "add-x"], { ...setup(), list: p.list });
  const t = setup();
  assert.equal(await run(["--root", p.root, "issue", "add-x"], { ...t, list: p.list }), 0);
  assert.deepEqual(t.lines, ["cairn-proofs/x#12"]);
  assert.deepEqual(t.calls, []); // local only: no GitHub call
});
