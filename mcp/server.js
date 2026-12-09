#!/usr/bin/env node
/**
 * MCP server exposing kedin-pdf's image-to-PDF conversion as a tool, so an
 * agent can turn a list of local image files into a single multi-page PDF
 * without shelling out or writing PDF-layout code itself.
 */

import path from "node:path";

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

import { createPdfFromImages } from "../src/pdfGenerator.js";
import { PDF_FORMATS, PDF_FORMAT_NAMES, DEFAULT_PDF_FORMAT } from "../src/pdfFormats.js";

const server = new McpServer({ name: "kedin-pdf", version: "2.0.0" });

server.registerTool(
  "list_pdf_formats",
  {
    title: "List supported PDF page formats",
    description:
      "List every page format accepted by create_pdf's `format` parameter, with its pixel/point dimensions.",
    inputSchema: {},
  },
  async () => ({
    content: [
      {
        type: "text",
        text: PDF_FORMAT_NAMES.map((name) => `${name} — ${PDF_FORMATS[name].description}`).join("\n"),
      },
    ],
  })
);

server.registerTool(
  "create_pdf",
  {
    title: "Create a multi-page PDF from images",
    description:
      "Creates a single multi-page PDF from a list of local image file paths, one image per page, " +
      "scaled to fit the chosen page format while preserving aspect ratio. Set split=true to slice " +
      "each image horizontally into consecutive page-sized slides instead, for carousel designs whose " +
      "elements run across slide boundaries (e.g. one 1920x800 image -> three 640x800 slides). " +
      "The response lists any images whose aspect ratio doesn't match the page.",
    inputSchema: {
      imagePaths: z
        .array(z.string())
        .min(1)
        .describe("Array of absolute or relative paths to the image files, in page order."),
      outputPath: z.string().describe("The file path where the generated PDF should be saved."),
      format: z
        .enum(PDF_FORMAT_NAMES)
        .optional()
        .describe(`Output page size (default "${DEFAULT_PDF_FORMAT}"). See list_pdf_formats for options.`),
      split: z
        .boolean()
        .optional()
        .describe(
          "Slice each image horizontally into consecutive page-sized slides that line up exactly " +
            "(default false). The slide count is the image's width divided by the page width at page height."
        ),
      slides: z
        .number()
        .int()
        .min(1)
        .optional()
        .describe("With split=true and a single image: force this many slides instead of computing it."),
    },
  },
  async ({ imagePaths, outputPath, format, split, slides }) => {
    try {
      const resolved = path.resolve(outputPath);
      const result = await createPdfFromImages(imagePaths, resolved, { format, split, slides });
      const lines = [
        `Created ${result.pageCount}-page PDF (${format ?? DEFAULT_PDF_FORMAT}${split ? ", split" : ""}) ` +
          `at: ${result.outputPath}`,
        ...result.warnings.map((w) => `⚠️ ${w}`),
      ];
      return { content: [{ type: "text", text: lines.join("\n") }] };
    } catch (error) {
      return {
        content: [{ type: "text", text: `Error generating PDF: ${error.message}` }],
        isError: true,
      };
    }
  }
);

const transport = new StdioServerTransport();
await server.connect(transport);
