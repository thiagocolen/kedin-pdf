/**
 * LinkedIn document-post limits (carousels are document posts).
 *
 * Verified against LinkedIn Help on 2026-12-09:
 * - https://www.linkedin.com/help/linkedin/answer/a518909
 *   ("The file size cannot exceed 100MB and 300 pages.")
 * - https://www.linkedin.com/help/linkedin/answer/a564109
 */
export const LINKEDIN_MAX_FILE_BYTES = 100 * 1024 * 1024;
export const LINKEDIN_MAX_PAGES = 300;

/** Human-readable size, e.g. 8.4 MB. */
export function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
