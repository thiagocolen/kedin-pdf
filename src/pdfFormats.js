/**
 * Supported output page sizes (PDF points == the pixel dimensions in the name).
 * All are 4:5 portrait, sized for image-carousel-style PDFs. 1080x1350 (and
 * 1200x1500) match LinkedIn's recommended carousel slide size.
 */
export const PDF_FORMATS = {
  "1080x1350": { width: 1080, height: 1350, description: "1080x1350 (4:5 portrait, LinkedIn recommended)" },
  "1200x1500": { width: 1200, height: 1500, description: "1200x1500 (4:5 portrait, LinkedIn alternative)" },
  "640x800": { width: 640, height: 800, description: "640x800 (4:5 portrait, larger)" },
  "480x600": { width: 480, height: 600, description: "480x600 (4:5 portrait, smaller)" },
};

export const PDF_FORMAT_NAMES = Object.keys(PDF_FORMATS);

export const DEFAULT_PDF_FORMAT = "1080x1350";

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
