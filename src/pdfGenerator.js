import PDFDocument from "pdfkit";
import * as fs from "node:fs";

import { resolvePdfFormat } from "./pdfFormats.js";
import { resolveResizeMode } from "./resizeModes.js";

/**
 * Creates a single multi-page PDF from a list of local image paths, one image
 * per page, resized to the chosen page format while preserving aspect ratio.
 *
 * @param {string[]} imagePaths - Paths to image files, in page order.
 * @param {string} outputPath - Where to write the generated PDF.
 * @param {{ format?: "640x800" | "480x600", resizeMode?: "cover" | "contain" }} [options]
 *   `resizeMode` defaults to "cover" (fill the page, crop overflow); "contain"
 *   fits the whole image and may leave white bars.
 * @returns {Promise<string>} The output path, once the PDF has been written.
 */
export async function createPdfFromImages(imagePaths, outputPath, options = {}) {
  if (!imagePaths || imagePaths.length === 0) {
    throw new Error("No image paths provided.");
  }

  for (const imgPath of imagePaths) {
    if (!fs.existsSync(imgPath)) {
      throw new Error(`Image file not found: ${imgPath}`);
    }
  }

  const { width, height } = resolvePdfFormat(options.format);
  const resizeMode = resolveResizeMode(options.resizeMode);
  // pdfkit's `cover` scales to fill the box; anything past the page edge is
  // clipped by the page itself, which gives a centred crop.
  const sizing = resizeMode === "cover" ? "cover" : "fit";

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ autoFirstPage: false });
    const stream = fs.createWriteStream(outputPath);

    stream.on("finish", () => resolve(outputPath));
    stream.on("error", reject);
    doc.on("error", reject);

    doc.pipe(stream);

    for (const imgPath of imagePaths) {
      doc.addPage({ size: [width, height], margin: 0 });
      doc.image(imgPath, 0, 0, {
        [sizing]: [width, height],
        align: "center",
        valign: "center",
      });
    }

    doc.end();
  });
}
