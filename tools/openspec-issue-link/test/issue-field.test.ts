// Copyright 2026 Always August, LLC. All rights reserved.

import assert from "node:assert/strict";
import { test } from "node:test";
import { IssueField, LinkError, type Request } from "../src/issue-field.ts";

const FIELD = 51495396;

function fake(data: unknown, fail?: { status: number }) {
  const calls: { route: string; params: Record<string, unknown> }[] = [];
  const request: Request = async (route, params) => {
    calls.push({ route, params });
    if (fail) throw Object.assign(new Error("boom"), fail);
    return { data };
  };
  return { request, calls };
}

test("get returns the value of the named field only", async () => {
  const { request, calls } = fake([
    { issue_field_id: 1, value: "other" },
    { issue_field_id: FIELD, value: "add-x" },
  ]);
  assert.equal(await new IssueField(request, "cairn-proofs/x", FIELD).get(12), "add-x");
  assert.equal(calls[0]?.route, "GET /repos/{owner}/{repo}/issues/{issue_number}/issue-field-values");
  assert.deepEqual(
    { owner: calls[0]?.params["owner"], repo: calls[0]?.params["repo"], n: calls[0]?.params["issue_number"] },
    { owner: "cairn-proofs", repo: "x", n: 12 },
  );
});

test("get returns null when the field is unset", async () => {
  const { request } = fake([{ issue_field_id: 1, value: "other" }]);
  assert.equal(await new IssueField(request, "cairn-proofs/x", FIELD).get(12), null);
});

test("set posts only the one field, never PUT", async () => {
  const { request, calls } = fake({});
  await new IssueField(request, "cairn-proofs/x", FIELD).set(12, "add-x");
  assert.equal(calls[0]?.route, "POST /repos/{owner}/{repo}/issues/{issue_number}/issue-field-values");
  assert.deepEqual(calls[0]?.params["issue_field_values"], [{ field_id: FIELD, value: "add-x" }]);
});

test("an HTTP error becomes a LinkError that names the status", async () => {
  const { request } = fake({}, { status: 404 });
  await assert.rejects(new IssueField(request, "cairn-proofs/x", FIELD).get(12), (e: Error) => {
    assert.ok(e instanceof LinkError);
    assert.match(e.message, /404/);
    return true;
  });
});

test("a malformed repo slug is rejected", () => {
  for (const bad of ["x", "a/b/c", "/b", "a/"]) {
    assert.throws(() => new IssueField(fake({}).request, bad, FIELD), LinkError);
  }
});
