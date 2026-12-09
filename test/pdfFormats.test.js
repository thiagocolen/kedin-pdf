import { test } from "node:test";
import assert from "node:assert/strict";
import * as path from "node:path";

import { createPdfFromImages, DEFAULT_PDF_FORMAT, PDF_FORMATS, PDF_FORMAT_NAMES } from "../src/index.js";
import { inspectPdf, makePng, tmpDir } from "./helpers/fixtures.js";

test("offers the LinkedIn-recommended formats and keeps the old ones", () => {
  assert.deepEqual(PDF_FORMAT_NAMES, ["1080x1350", "1200x1500", "640x800", "480x600"]);
  assert.equal(DEFAULT_PDF_FORMAT, "1080x1350");
});

test("every format is 4:5 and its name matches its size", () => {
  for (const [name, { width, height }] of Object.entries(PDF_FORMATS)) {
    assert.equal(name, `${width}x${height}`);
    assert.equal(width / height, 0.8, name);
  }
});

for (const name of PDF_FORMAT_NAMES) {
  test(`creates pages at ${name}`, async () => {
    const dir = tmpDir();
    const img = makePng(path.join(dir, "slide.png"), 40, 50);
    const out = path.join(dir, "out.pdf");
    await createPdfFromImages([img], out, { format: name });
    assert.deepEqual(inspectPdf(out).pages, [{ width: PDF_FORMATS[name].width, height: PDF_FORMATS[name].height }]);
  });
}

test("rejects an unknown format", async () => {
  const dir = tmpDir();
  const img = makePng(path.join(dir, "slide.png"), 40, 50);
  await assert.rejects(createPdfFromImages([img], path.join(dir, "o.pdf"), { format: "1x1" }), /Unknown PDF format "1x1"/);
});
