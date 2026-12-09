/**
 * Test helpers: generate solid-colour PNG fixtures without extra dependencies,
 * and inspect the PDFs pdfkit produces (page sizes, image draw transforms,
 * number of embedded image objects).
 */

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import * as zlib from "node:zlib";

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

/** Writes a solid-colour 8-bit RGB PNG of the given size and returns its path. */
export function makePng(filePath, width, height, rgb = [200, 60, 60]) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type: RGB
  const row = Buffer.alloc(1 + width * 3);
  for (let x = 0; x < width; x++) row.set(rgb, 1 + x * 3);
  const raw = Buffer.concat(Array.from({ length: height }, () => row));
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
  fs.writeFileSync(filePath, png);
  return filePath;
}

/** Creates a fresh temporary directory for one test. */
export function tmpDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "kedin-pdf-test-"));
}

/**
 * Parses a pdfkit-generated PDF.
 * - `pages`: [{ width, height }] from each page's MediaBox, in order.
 * - `draws`: one entry per image draw, { page, a, d, e, f } from the
 *   `a b c d e f cm /Ix Do` operator (a = drawn width, d = -drawn height,
 *   e = x, f = y + drawn height, because pdfkit flips the y axis).
 * - `imageObjects`: number of embedded image XObjects.
 */
export function inspectPdf(filePath) {
  const bin = fs.readFileSync(filePath).toString("latin1");

  const pages = [...bin.matchAll(/\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/g)].map((m) => ({
    width: Number(m[1]),
    height: Number(m[2]),
  }));

  const draws = [];
  let page = 0;
  for (const m of bin.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)) {
    let text;
    try {
      text = zlib.inflateSync(Buffer.from(m[1], "latin1")).toString("latin1");
    } catch {
      continue;
    }
    const ops = [...text.matchAll(/([-\d.]+) [-\d.]+ [-\d.]+ ([-\d.]+) ([-\d.]+) ([-\d.]+) cm\s*\/I\d+ Do/g)];
    if (ops.length === 0) continue;
    for (const op of ops) {
      draws.push({ page, a: Number(op[1]), d: Number(op[2]), e: Number(op[3]), f: Number(op[4]) });
    }
    page++;
  }

  const imageObjects = (bin.match(/\/Subtype \/Image/g) ?? []).length;

  return { pages, draws, imageObjects };
}
