import { test } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";

import { createPdfFromImages } from "../src/index.js";
import { inspectPdf, makePng, tmpDir } from "./helpers/fixtures.js";

async function run(images, options) {
  const dir = tmpDir();
  const paths = images.map(([w, h], i) => makePng(path.join(dir, `img${i}.png`), w, h));
  const out = path.join(dir, "out.pdf");
  const result = await createPdfFromImages(paths, out, { format: "640x800", ...options });
  return { result, pdf: inspectPdf(out), out, paths };
}

test("returns outputPath, pageCount and warnings", async () => {
  const { result, out } = await run([[64, 80]]);
  assert.deepEqual(result, { outputPath: out, pageCount: 1, warnings: [] });
});

test("warns about images that aren't 4:5, without failing", async () => {
  const { result, pdf } = await run([[64, 80], [100, 100]]);
  assert.equal(pdf.pages.length, 2);
  assert.equal(result.warnings.length, 1);
  assert.match(result.warnings[0], /^image 2 \(img1\.png, 100x100\): aspect ratio doesn't match the 640x800 page/);
});

test("tolerates ratios within 1% of 4:5", async () => {
  const { result } = await run([[401, 500]]);
  assert.deepEqual(result.warnings, []);
});

test("split slices an exact 3-slide canvas into aligned pages", async () => {
  const { result, pdf } = await run([[1920, 800]], { split: true });
  assert.equal(result.pageCount, 3);
  assert.deepEqual(result.warnings, []);
  assert.equal(pdf.pages.length, 3);
  // Same 1920x800 drawing on every page, shifted by exactly one page width.
  assert.deepEqual(
    pdf.draws.map(({ a, d, e, f }) => ({ a, d, e, f })),
    [0, -640, -1280].map((e) => ({ a: 1920, d: -800, e, f: 800 }))
  );
});

test("split embeds the image once, not once per slide", async () => {
  const { pdf, out, paths } = await run([[1920, 800]], { split: true });
  assert.equal(pdf.imageObjects, 1);
  assert.ok(fs.statSync(out).size < fs.statSync(paths[0]).size * 1.5);
});

test("split keeps a 4:5 image as one slide and concatenates images in order", async () => {
  const { result, pdf } = await run([[64, 80], [1280, 800], [64, 80]], { split: true });
  assert.equal(result.pageCount, 4);
  assert.deepEqual(pdf.draws.map((d) => d.e), [0, 0, -640, 0]);
});

test("split crops overflow evenly from both ends and warns", async () => {
  // 2000x800 -> round(2.5 / 0.8) = 3 slides (1920 wide): 40px cropped each side.
  const { result, pdf } = await run([[2000, 800]], { split: true });
  assert.equal(result.pageCount, 3);
  assert.equal(pdf.draws[0].e, -40);
  assert.equal(result.warnings.length, 1);
  assert.match(result.warnings[0], /40px from the left and right edges will be cropped\. Use 1920x800/);
});

test("slides overrides the computed count", async () => {
  // 1920x800 forced into 2 slides: scaled to cover 1280x800 strip => 1920x800, 320px cropped each side.
  const { result, pdf } = await run([[1920, 800]], { split: true, slides: 2 });
  assert.equal(result.pageCount, 2);
  assert.deepEqual(pdf.draws.map((d) => d.e), [-320, -960]);
  assert.equal(result.warnings.length, 1);
});

test("slides that need more width than the image scales it up and crops top/bottom", async () => {
  // 1280x800 forced into 3 slides: strip is 1920x800, so the image is drawn 1920x1200, 200pt cropped top & bottom.
  const { pdf, result } = await run([[1280, 800]], { split: true, slides: 3 });
  assert.equal(pdf.draws[0].a, 1920);
  assert.equal(pdf.draws[0].d, -1200);
  assert.match(result.warnings[0], /from the top and bottom edges/);
});

test("validates slides", async () => {
  await assert.rejects(run([[1920, 800]], { slides: 3 }), /only be used together with `split: true`/);
  await assert.rejects(run([[1920, 800]], { split: true, slides: 0 }), /positive integer/);
  await assert.rejects(run([[1920, 800], [64, 80]], { split: true, slides: 3 }), /single image/);
});
