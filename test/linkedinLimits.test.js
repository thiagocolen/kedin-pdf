import { test } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

import { createPdfFromImages, LINKEDIN_MAX_FILE_BYTES, LINKEDIN_MAX_PAGES } from "../src/index.js";
import { formatBytes } from "../src/linkedinLimits.js";
import { makePng, tmpDir } from "./helpers/fixtures.js";

function fixtures(count) {
  const dir = tmpDir();
  const img = makePng(path.join(dir, "slide.png"), 64, 80);
  return { dir, images: Array(count).fill(img), out: path.join(dir, "out.pdf") };
}

test("exposes LinkedIn's documented limits", () => {
  assert.equal(LINKEDIN_MAX_FILE_BYTES, 100 * 1024 * 1024);
  assert.equal(LINKEDIN_MAX_PAGES, 300);
});

test("formats byte sizes for humans", () => {
  assert.equal(formatBytes(512), "512 B");
  assert.equal(formatBytes(2048), "2.0 KB");
  assert.equal(formatBytes(8.4 * 1024 * 1024), "8.4 MB");
});

test("reports page count and file size with no warnings under the limits", async () => {
  const { images, out } = fixtures(2);
  const result = await createPdfFromImages(images, out);
  assert.equal(result.outputPath, out);
  assert.equal(result.pageCount, 2);
  assert.equal(result.fileSizeBytes, fs.statSync(out).size);
  assert.deepEqual(result.warnings, []);
});

test("warns when the real 300-page limit is exceeded", async () => {
  const { images, out } = fixtures(301);
  const result = await createPdfFromImages(images, out);
  assert.equal(result.pageCount, 301);
  assert.deepEqual(result.warnings, ["301 pages exceeds LinkedIn's 300-page document limit."]);
});

test("strictLinkedIn fails on too many pages before writing anything", async () => {
  const { images, out } = fixtures(3);
  await assert.rejects(
    createPdfFromImages(images, out, { strictLinkedIn: true, limits: { maxPages: 2 } }),
    /3 pages exceeds LinkedIn's 2-page document limit/
  );
  assert.equal(fs.existsSync(out), false);
});

test("warns when the file size limit is exceeded and keeps the file", async () => {
  const { images, out } = fixtures(1);
  const result = await createPdfFromImages(images, out, { limits: { maxFileBytes: 100 } });
  assert.equal(result.warnings.length, 1);
  assert.match(result.warnings[0], /exceeds LinkedIn's 100 B document limit — re-export the images as JPG/);
  assert.ok(fs.existsSync(out));
});

test("strictLinkedIn fails on an oversized file but keeps it on disk", async () => {
  const { images, out } = fixtures(1);
  await assert.rejects(
    createPdfFromImages(images, out, { strictLinkedIn: true, limits: { maxFileBytes: 100 } }),
    /document limit .* The PDF was still written to/
  );
  assert.ok(fs.existsSync(out));
});

test("create_pdf reports page count and size, and accepts strictLinkedIn", async () => {
  const serverPath = fileURLToPath(new URL("../mcp/server.js", import.meta.url));
  const client = new Client({ name: "kedin-pdf-test", version: "0.0.0" });
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [serverPath] }));
  try {
    const { tools } = await client.listTools();
    const createPdf = tools.find((t) => t.name === "create_pdf");
    assert.equal(createPdf.inputSchema.properties.strictLinkedIn.type, "boolean");

    const { images, out } = fixtures(2);
    const result = await client.callTool({
      name: "create_pdf",
      arguments: { imagePaths: images, outputPath: out, strictLinkedIn: true },
    });
    assert.ok(!result.isError, result.content[0].text);
    assert.match(result.content[0].text, /^Created 2-page PDF \(640x800, [\d.]+ KB\) at: /);
  } finally {
    await client.close();
  }
});
