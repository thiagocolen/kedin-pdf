import PDFDocument from "pdfkit";
import * as fs from "node:fs";

import { resolvePdfFormat } from "./pdfFormats.js";
import { LINKEDIN_MAX_FILE_BYTES, LINKEDIN_MAX_PAGES, formatBytes } from "./linkedinLimits.js";

/**
 * Creates a single multi-page PDF from a list of local image paths, one image
 * per page, scaled to fit the chosen page format while preserving aspect ratio.
 *
 * The result is checked against LinkedIn's document limits (100 MB, 300
 * pages). Exceeding them adds a warning; with `strictLinkedIn: true` it is an
 * error instead. An oversized file is kept on disk either way.
 *
 * @param {string[]} imagePaths - Paths to image files, in page order.
 * @param {string} outputPath - Where to write the generated PDF.
 * @param {{
 *   format?: "640x800" | "480x600",
 *   strictLinkedIn?: boolean,
 *   limits?: { maxFileBytes?: number, maxPages?: number },
 * }} [options]
 *   `limits` overrides the LinkedIn defaults (e.g. for other platforms).
 * @returns {Promise<{ outputPath: string, pageCount: number, fileSizeBytes: number, warnings: string[] }>}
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
  const strict = options.strictLinkedIn === true;
  const maxPages = options.limits?.maxPages ?? LINKEDIN_MAX_PAGES;
  const maxFileBytes = options.limits?.maxFileBytes ?? LINKEDIN_MAX_FILE_BYTES;
  const warnings = [];

  const pageCount = imagePaths.length;
  if (pageCount > maxPages) {
    const message = `${pageCount} pages exceeds LinkedIn's ${maxPages}-page document limit.`;
    if (strict) throw new Error(message);
    warnings.push(message);
  }

  await new Promise((resolve, reject) => {
    const doc = new PDFDocument({ autoFirstPage: false });
    const stream = fs.createWriteStream(outputPath);

    stream.on("finish", resolve);
    stream.on("error", reject);
    doc.on("error", reject);

    doc.pipe(stream);

    for (const imgPath of imagePaths) {
      doc.addPage({ size: [width, height], margin: 0 });
      doc.image(imgPath, 0, 0, {
        fit: [width, height],
        align: "center",
        valign: "center",
      });
    }

    doc.end();
  });

  const fileSizeBytes = fs.statSync(outputPath).size;
  if (fileSizeBytes > maxFileBytes) {
    // pdfkit embeds images as-is, so the PDF is about as big as its inputs.
    const message =
      `${formatBytes(fileSizeBytes)} exceeds LinkedIn's ${formatBytes(maxFileBytes)} document limit — ` +
      "re-export the images as JPG or reduce their size.";
    if (strict) throw new Error(`${message} The PDF was still written to ${outputPath}.`);
    warnings.push(message);
  }

  return { outputPath, pageCount, fileSizeBytes, warnings };
}
