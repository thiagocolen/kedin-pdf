/**
 * Supported output page sizes (PDF points == the pixel dimensions in the name).
 * Both are 4:5 portrait, sized for image-carousel-style PDFs.
 */
export const PDF_FORMATS = {
  "640x800": { width: 640, height: 800, description: "640x800 (4:5 portrait, larger)" },
  "480x600": { width: 480, height: 600, description: "480x600 (4:5 portrait, smaller)" },
};

export const PDF_FORMAT_NAMES = Object.keys(PDF_FORMATS);

export const DEFAULT_PDF_FORMAT = "640x800";

export function resolvePdfFormat(format) {
  const name = format ?? DEFAULT_PDF_FORMAT;
  const size = PDF_FORMATS[name];
  if (!size) {
    throw new Error(
      `Unknown PDF format "${name}". Supported formats: ${PDF_FORMAT_NAMES.join(", ")}`
    );
  }
  return size;
}
