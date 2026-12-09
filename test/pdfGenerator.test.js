import { test } from "node:test";
import assert from "node:assert/strict";
import * as path from "node:path";

import { createPdfFromImages } from "../src/index.js";
import { inspectPdf, makePng, tmpDir } from "./helpers/fixtures.js";

test("creates one page per image at the default format", async () => {
  const dir = tmpDir();
  const a = makePng(path.join(dir, "a.png"), 64, 80);
  const b = makePng(path.join(dir, "b.png"), 64, 80);
  const out = path.join(dir, "out.pdf");

  await createPdfFromImages([a, b], out);

  const { pages } = inspectPdf(out);
  assert.equal(pages.length, 2);
  for (const p of pages) assert.deepEqual(p, { width: 1080, height: 1350 });
});

test("rejects an empty image list", async () => {
  await assert.rejects(createPdfFromImages([], "out.pdf"), /No image paths provided/);
});

test("rejects a missing image", async () => {
  await assert.rejects(createPdfFromImages(["./does-not-exist.png"], "out.pdf"), /Image file not found/);
});
