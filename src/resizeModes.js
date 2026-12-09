/**
 * How each image is fitted onto its page.
 * - "cover":   scale the image to fill the whole page, cropping any overflow
 *              (centred). No white space.
 * - "contain": scale the image to fit entirely within the page (centred).
 *              May leave white bars when aspect ratios differ.
 */
export const RESIZE_MODES = ["cover", "contain"];

export const DEFAULT_RESIZE_MODE = "cover";

export function resolveResizeMode(resizeMode) {
  const mode = resizeMode ?? DEFAULT_RESIZE_MODE;
  if (!RESIZE_MODES.includes(mode)) {
    throw new Error(`Unknown resizeMode "${mode}". Supported: ${RESIZE_MODES.join(", ")}`);
  }
  return mode;
}
