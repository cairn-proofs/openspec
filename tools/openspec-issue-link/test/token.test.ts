// Copyright 2026 Always August, LLC. All rights reserved.

import assert from "node:assert/strict";
import { test } from "node:test";
import { LinkError } from "../src/issue-field.ts";
import { resolveToken } from "../src/token.ts";

const never = async (): Promise<string | null> => {
  throw new Error("gh must not be called");
};

test("GH_TOKEN wins over GITHUB_TOKEN and gh", async () => {
  assert.equal(await resolveToken({ GH_TOKEN: "a", GITHUB_TOKEN: "b" }, never), "a");
});

test("GITHUB_TOKEN is used when GH_TOKEN is unset or empty", async () => {
  assert.equal(await resolveToken({ GITHUB_TOKEN: "b" }, never), "b");
  assert.equal(await resolveToken({ GH_TOKEN: "", GITHUB_TOKEN: "b" }, never), "b");
});

test("gh auth token is the fallback", async () => {
  assert.equal(await resolveToken({}, async () => "from-gh"), "from-gh");
});

test("no token anywhere is a LinkError that says what to do", async () => {
  await assert.rejects(resolveToken({}, async () => null), (e: Error) => {
    assert.ok(e instanceof LinkError);
    assert.match(e.message, /GH_TOKEN.*gh auth login/);
    return true;
  });
});
