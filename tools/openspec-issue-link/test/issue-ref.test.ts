// Copyright 2026 Always August, LLC. All rights reserved.

import assert from "node:assert/strict";
import { test } from "node:test";
import { LinkError } from "../src/issue-field.ts";
import { formatIssueRef, parseIssueRef, resolveRepo } from "../src/issue-ref.ts";

test("parses a bare number", () => {
  assert.deepEqual(parseIssueRef("277"), { slug: null, number: 277 });
});

test("parses a slug", () => {
  assert.deepEqual(parseIssueRef("cairn-proofs/oscal-bindings-specs#277"), { slug: "cairn-proofs/oscal-bindings-specs", number: 277 });
});

test("parses an issue URL, with or without a trailing slash, query or fragment", () => {
  const want = { slug: "cairn-proofs/oscal-bindings-specs", number: 277 };
  for (const url of [
    "https://github.com/cairn-proofs/oscal-bindings-specs/issues/277",
    "https://github.com/cairn-proofs/oscal-bindings-specs/issues/277/",
    "https://github.com/cairn-proofs/oscal-bindings-specs/issues/277#issuecomment-1",
    "https://github.com/cairn-proofs/oscal-bindings-specs/issues/277?x=1",
  ]) {
    assert.deepEqual(parseIssueRef(url), want, url);
  }
});

test("trims surrounding whitespace", () => {
  assert.deepEqual(parseIssueRef(" 12\n"), { slug: null, number: 12 });
});

test("rejects everything else", () => {
  for (const bad of [
    "", "0", "012", "+12", "1.5", "12abc", "#12", "o/r", "o/r#", "o/r #12", "o/r#0", "/r#1", "o//r#1", "a/b/c#1",
    "http://github.com/o/r/issues/1", "https://example.com/o/r/issues/1", "https://github.com/o/r/pull/1", "https://github.com/o/r/issues/x",
  ]) {
    assert.throws(() => parseIssueRef(bad), LinkError, JSON.stringify(bad));
  }
});

test("formatIssueRef writes owner/repo#number", () => {
  assert.equal(formatIssueRef("o/r", 5), "o/r#5");
});

test("resolveRepo: a named repository wins, a number falls back to --repo then origin", async () => {
  const origin = async () => "from/origin";
  assert.equal(await resolveRepo({ slug: "o/r", number: 1 }, undefined, origin), "o/r");
  assert.equal(await resolveRepo({ slug: "O/R", number: 1 }, "o/r", origin), "O/R");
  assert.equal(await resolveRepo({ slug: null, number: 1 }, "opt/repo", origin), "opt/repo");
  assert.equal(await resolveRepo({ slug: null, number: 1 }, undefined, origin), "from/origin");
});

test("resolveRepo rejects a named repository that disagrees with --repo", async () => {
  await assert.rejects(resolveRepo({ slug: "o/r", number: 1 }, "x/y", async () => "z/z"), LinkError);
});
