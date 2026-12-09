import { test } from "node:test";
import assert from "node:assert/strict";
import * as path from "node:path";

import { createPdfFromImages, DEFAULT_RESIZE_MODE, RESIZE_MODES } from "../src/index.js";
import { inspectPdf, makePng, tmpDir } from "./helpers/fixtures.js";

function squarePdf(resizeMode) {
  const dir = tmpDir();
  const img = makePng(path.join(dir, "square.png"), 100, 100);
  const out = path.join(dir, "out.pdf");
  return createPdfFromImages([img], out, { format: "640x800", resizeMode }).then(() => inspectPdf(out));
}

test("exports the supported resize modes", () => {
  assert.deepEqual(RESIZE_MODES, ["cover", "contain"]);
  assert.equal(DEFAULT_RESIZE_MODE, "cover");
});

test('"cover" fills the page and crops a 1:1 image horizontally', async () => {
  const { draws } = await squarePdf("cover");
  // 1:1 on a 640x800 page: scaled to 800x800, centred => x = -80.
  assert.deepEqual(draws[0], { page: 0, a: 800, d: -800, e: -80, f: 800 });
});

test('"contain" fits a 1:1 image with bars above and below', async () => {
  const { draws } = await squarePdf("contain");
  // 1:1 on a 640x800 page: scaled to 640x640, centred => y = 80.
  assert.deepEqual(draws[0], { page: 0, a: 640, d: -640, e: 0, f: 720 });
});

test("defaults to cover", async () => {
  const { draws } = await squarePdf(undefined);
  assert.equal(draws[0].a, 800);
});

test("rejects an unknown resizeMode", async () => {
  await assert.rejects(squarePdf("stretch"), /Unknown resizeMode "stretch"/);
});
