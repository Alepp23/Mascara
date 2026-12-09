import test from "node:test";
import assert from "node:assert/strict";
import { attachmentURL, parseSubmission, fetchArchivePage } from "../archive-data.mjs";

const image = "https://github.com/user-attachments/assets/01234567-89ab-cdef-0123-456789abcdef";
const submission = {
  number: 8, state: "open", title: "[Mask] Fuego", user: { login: "mask-maker" },
  body: `### Mask name\n\nFuego\n\n### Mask image\n\n![Fuego](${image})\n\n### About your mask\n\nInspired by fire.`,
};

test("real form submissions produce shared mask records", () => {
  assert.deepEqual(parseSubmission(submission), {
    id: 8, name: "Fuego", author: "mask-maker", image,
    description: "Inspired by fire.", source: "https://github.com/Alepp23/Mascara/issues/8",
  });
});
test("accepts GitHub's HTML attachment format and optional empty description", () => {
  const body = submission.body.replace(`![Fuego](${image})`, `<img width="1024" alt="mask" src="${image}" />`).replace("Inspired by fire.", "_No response_");
  assert.equal(parseSubmission({ ...submission, body }).image, image);
  assert.equal(parseSubmission({ ...submission, body }).description, "");
});
test("closed posts, pull requests, incomplete forms, and unrelated issues stay out", () => {
  for (const change of [{ state: "closed" }, { pull_request: {} }, { title: "Bug report" }, { body: "### Mask name\nFuego" }, { number: -1 }, { user: { login: "<script>" } }]) {
    assert.equal(parseSubmission({ ...submission, ...change }), null);
  }
});
test("only GitHub image attachments are accepted, never external or executable URLs", () => {
  for (const url of ["javascript:alert(1)", "https://github.com.evil.test/user-attachments/assets/abc", "https://evil.test/image.jpg", "https://github.com/owner/repo/blob/main/x.svg", "http://github.com/user-attachments/assets/abc", "https://token@github.com/user-attachments/assets/abc", "https://user-images.githubusercontent.com/123/abc.svg"]) {
    assert.equal(attachmentURL(url), null);
  }
  assert.equal(attachmentURL("https://user-images.githubusercontent.com/123/abc-123.jpg"), "https://user-images.githubusercontent.com/123/abc-123.jpg");
});
test("unsafe images cannot become archive entries; untrusted text stays plain text", () => {
  assert.equal(parseSubmission({ ...submission, body: submission.body.replace(image, "https://evil.test/x.jpg") }), null);
  assert.equal(parseSubmission({ ...submission, body: submission.body.replace("Fuego\n", "<script>alert(1)</script>\n") }).name, "<script>alert(1)</script>");
});
test("fetch filters mixed issue results and passes pagination without credentials", async () => {
  const result = await fetchArchivePage(2, async (url, options) => {
    assert.equal(new URL(url).searchParams.get("page"), "2");
    assert.equal(options.headers.Authorization, undefined);
    return { ok: true, json: async () => [submission, { ...submission, pull_request: {} }] };
  });
  assert.equal(result.masks.length, 1);
  assert.equal(result.hasMore, false);
  const full = await fetchArchivePage(1, async () => ({ ok: true, json: async () => Array(100).fill(submission) }));
  assert.equal(full.hasMore, true);
});
test("rate limits, server errors, malformed payloads, and network failures surface for retry", async () => {
  await assert.rejects(fetchArchivePage(1, async () => ({ ok: false, status: 403 })), /rate-limit/);
  await assert.rejects(fetchArchivePage(1, async () => ({ ok: false, status: 500 })), /unavailable/);
  await assert.rejects(fetchArchivePage(1, async () => ({ ok: true, json: async () => ({ message: "wrong shape" }) })), /unavailable/);
  await assert.rejects(fetchArchivePage(1, async () => { throw new Error("offline"); }), /offline/);
});
