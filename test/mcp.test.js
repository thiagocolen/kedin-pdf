import { test } from "node:test";
import assert from "node:assert/strict";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

import { inspectPdf, makePng, tmpDir } from "./helpers/fixtures.js";

const serverPath = fileURLToPath(new URL("../mcp/server.js", import.meta.url));

async function withClient(fn) {
  const client = new Client({ name: "kedin-pdf-test", version: "0.0.0" });
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [serverPath] }));
  try {
    return await fn(client);
  } finally {
    await client.close();
  }
}

test("create_pdf exposes and honours resizeMode", async () => {
  await withClient(async (client) => {
    const { tools } = await client.listTools();
    const createPdf = tools.find((t) => t.name === "create_pdf");
    assert.deepEqual(createPdf.inputSchema.properties.resizeMode.enum, ["cover", "contain"]);

    const dir = tmpDir();
    const img = makePng(path.join(dir, "square.png"), 100, 100);
    const out = path.join(dir, "out.pdf");
    const result = await client.callTool({
      name: "create_pdf",
      arguments: { imagePaths: [img], outputPath: out, resizeMode: "contain" },
    });

    assert.ok(!result.isError, result.content[0].text);
    assert.match(result.content[0].text, /\(640x800, contain\)/);
    assert.equal(inspectPdf(out).draws[0].a, 640);
  });
});

test("create_pdf rejects an invalid resizeMode", async () => {
  await withClient(async (client) => {
    const dir = tmpDir();
    const img = makePng(path.join(dir, "square.png"), 100, 100);
    const result = await client.callTool({
      name: "create_pdf",
      arguments: { imagePaths: [img], outputPath: path.join(dir, "out.pdf"), resizeMode: "stretch" },
    });
    assert.equal(result.isError, true);
    assert.match(result.content[0].text, /resizeMode|stretch/);
  });
});
