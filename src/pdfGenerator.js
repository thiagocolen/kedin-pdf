import PDFDocument from "pdfkit";
import * as fs from "node:fs";
import * as path from "node:path";

import { resolvePdfFormat } from "./pdfFormats.js";

/** Relative aspect-ratio difference tolerated before warning (1%). */
const RATIO_TOLERANCE = 0.01;

/**
 * Creates a single multi-page PDF from a list of local image paths.
 *
 * By default each image becomes one page, scaled to fit the chosen page format
 * while preserving aspect ratio. With `split: true`, each image is instead
 * sliced horizontally into consecutive pages that line up exactly, for
 * carousel designs whose elements run across slide boundaries (design one
 * wide canvas, e.g. 3240x1350 for three 1080x1350 slides).
 *
 * @param {string[]} imagePaths - Paths to image files, in page order.
 * @param {string} outputPath - Where to write the generated PDF.
 * @param {{ format?: "640x800" | "480x600", split?: boolean, slides?: number }} [options]
 *   `split` slices each image into page-sized slides; `slides` overrides the
 *   computed slide count (only allowed with `split` and a single image).
 * @returns {Promise<{ outputPath: string, pageCount: number, warnings: string[] }>}
 *   Resolves once the PDF has been written. `warnings` lists images whose
 *   aspect ratio doesn't match the page (or the slide strip, when splitting).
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

  const page = resolvePdfFormat(options.format);
  const split = options.split === true;
  const slides = options.slides;

  if (slides !== undefined) {
    if (!split) throw new Error("`slides` can only be used together with `split: true`.");
    if (!Number.isInteger(slides) || slides < 1) throw new Error("`slides` must be a positive integer.");
    if (imagePaths.length !== 1) throw new Error("`slides` can only be used with a single image.");
  }

  const doc = new PDFDocument({ autoFirstPage: false });
  const warnings = [];

  // Plan every page before opening the output file, so a bad image fails
  // without leaving a partial PDF behind. openImage() caches by path, so the
  // later doc.image() calls reuse the same embedded image.
  const plan = imagePaths.map((imgPath, index) => {
    const img = imageSize(doc, imgPath);
    const label = `image ${index + 1} (${path.basename(imgPath)}, ${img.width}x${img.height})`;
    return split
      ? planSplit(imgPath, img, page, slides, label, warnings)
      : planSingle(imgPath, img, page, label, warnings);
  });

  return new Promise((resolve, reject) => {
    const stream = fs.createWriteStream(outputPath);
    let pageCount = 0;

    stream.on("finish", () => resolve({ outputPath, pageCount, warnings }));
    stream.on("error", reject);
    doc.on("error", reject);

    doc.pipe(stream);

    for (const draw of plan.flat()) {
      doc.addPage({ size: [page.width, page.height], margin: 0 });
      doc.image(draw.imgPath, draw.x, draw.y, draw.options);
      pageCount++;
    }

    doc.end();
  });
}

/** Image pixel size, honouring EXIF orientation the way pdfkit draws it. */
function imageSize(doc, imgPath) {
  const img = doc.openImage(imgPath);
  return img.orientation > 4
    ? { width: img.height, height: img.width }
    : { width: img.width, height: img.height };
}

function ratioMismatch(a, b) {
  return Math.abs(a - b) / b > RATIO_TOLERANCE;
}

function planSingle(imgPath, img, page, label, warnings) {
  if (ratioMismatch(img.width / img.height, page.width / page.height)) {
    warnings.push(
      `${label}: aspect ratio doesn't match the ${page.width}x${page.height} page, ` +
        "so it will be letterboxed (white bars)."
    );
  }
  return [{ imgPath, x: 0, y: 0, options: { fit: [page.width, page.height], align: "center", valign: "center" } }];
}

/**
 * Slices one image into `n` page-sized slides. The image is scaled once to
 * cover the whole n-page strip and drawn on every page shifted left by one
 * page width per slide; the page edge clips everything outside the slide.
 * Any overflow (image not exactly n slides wide) is cropped evenly from both
 * ends.
 */
function planSplit(imgPath, img, page, slidesOverride, label, warnings) {
  const imgRatio = img.width / img.height;
  const pageRatio = page.width / page.height;
  const n = slidesOverride ?? Math.max(1, Math.round(imgRatio / pageRatio));

  const stripW = n * page.width;
  const scale = Math.max(page.height / img.height, stripW / img.width);
  const drawW = img.width * scale;
  const drawH = img.height * scale;
  const offsetX = (drawW - stripW) / 2;
  const offsetY = (drawH - page.height) / 2;

  if (ratioMismatch(imgRatio, stripW / page.height)) {
    const cropX = Math.round(offsetX / scale);
    const cropY = Math.round(offsetY / scale);
    const where = cropX > 0 ? `${cropX}px from the left and right edges` : `${cropY}px from the top and bottom edges`;
    warnings.push(
      `${label}: not an exact multiple of the ${page.width}x${page.height} page for ${n} slide(s), ` +
        `so ${where} will be cropped. Use ${Math.round(n * img.height * pageRatio)}x${img.height} for an exact fit.`
    );
  }

  return Array.from({ length: n }, (_, i) => ({
    imgPath,
    x: -(i * page.width) - offsetX,
    y: -offsetY,
    options: { width: drawW, height: drawH },
  }));
}
