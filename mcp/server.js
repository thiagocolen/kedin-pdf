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
import { RESIZE_MODES, DEFAULT_RESIZE_MODE } from "../src/resizeModes.js";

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
      "resized to the chosen page format while preserving aspect ratio. By default (resizeMode " +
      '"cover") each image fills the whole page and any overflow is cropped; use "contain" to fit ' +
      "the whole image on the page instead, which may leave white bars.",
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
      resizeMode: z
        .enum(RESIZE_MODES)
        .optional()
        .describe(
          `How each image fills the page (default "${DEFAULT_RESIZE_MODE}"). "cover" fills the whole ` +
            'page and crops any overflow; "contain" fits the whole image and may leave white bars.'
        ),
    },
  },
  async ({ imagePaths, outputPath, format, resizeMode }) => {
    try {
      const resolved = path.resolve(outputPath);
      const resultPath = await createPdfFromImages(imagePaths, resolved, { format, resizeMode });
      return {
        content: [
          {
            type: "text",
            text:
              `Created ${imagePaths.length}-page PDF ` +
              `(${format ?? DEFAULT_PDF_FORMAT}, ${resizeMode ?? DEFAULT_RESIZE_MODE}) at: ${resultPath}`,
          },
        ],
      };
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
