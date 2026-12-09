import { test } from "node:test";
import assert from "node:assert/strict";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

import { inspectPdf, makePng, tmpDir } from "./helpers/fixtures.js";

const serverPath = fileURLToPath(new URL("../mcp/server.js", import.meta.url));

test("create_pdf supports split and reports page count and warnings", async () => {
  const client = new Client({ name: "kedin-pdf-test", version: "0.0.0" });
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [serverPath] }));
  try {
    const dir = tmpDir();
    const wide = makePng(path.join(dir, "wide.png"), 1920, 800);
    const square = makePng(path.join(dir, "square.png"), 100, 100);
    const out = path.join(dir, "out.pdf");

    const result = await client.callTool({
      name: "create_pdf",
      arguments: { imagePaths: [wide, square], outputPath: out, split: true },
    });

    assert.ok(!result.isError, result.content[0].text);
    const [summary, ...warnings] = result.content[0].text.split("\n");
    assert.match(summary, /^Created 4-page PDF \(640x800, split\) at: /);
    assert.equal(warnings.length, 1);
    assert.match(warnings[0], /^⚠️ image 2 \(square\.png/);
    assert.equal(inspectPdf(out).pages.length, 4);
  } finally {
    await client.close();
  }
});
