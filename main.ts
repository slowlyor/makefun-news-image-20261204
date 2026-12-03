// The World in One Day — Friday 4 December 2026.
// A newspaper front page summing up the day's world news, drawn from scratch:
// hand-written PNG encoder (CRC32 + zlib deflate from the Node standard
// library) and a hand-built 5x7 bitmap font. Node 22, stdlib only,
// deterministic, no network, no image files read.

import * as fs from "node:fs";
import * as path from "node:path";
import * as zlib from "node:zlib";

const W = 1024;
const H = 1024;

// ---------------------------------------------------------------- palette
const PAPER: RGB = [247, 243, 232];
const INK: RGB = [22, 22, 30];
const NAVY: RGB = [18, 32, 62];
const RED: RGB = [176, 32, 32];
const GOLD: RGB = [176, 141, 58];
const TEAL: RGB = [14, 110, 110];
const GREY: RGB = [96, 96, 96];
const WHITE: RGB = [250, 250, 246];
const LIGHT: RGB = [233, 227, 211];
const PALE_BLUE: RGB = [214, 226, 238];

type RGB = [number, number, number];

// ---------------------------------------------------------------- canvas
const px = new Uint8Array(W * H * 3);

function setPixel(x: number, y: number, c: RGB): void {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  px[i] = c[0];
  px[i + 1] = c[1];
  px[i + 2] = c[2];
}

function fillRect(x: number, y: number, w: number, h: number, c: RGB): void {
  for (let j = y; j < y + h; j++) {
    for (let i = x; i < x + w; i++) setPixel(i, j, c);
  }
}

function drawLine(x0: number, y0: number, x1: number, y1: number, c: RGB): void {
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  let x = x0;
  let y = y0;
  for (;;) {
    setPixel(x, y, c);
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y += sy;
    }
  }
}

function fillCircle(cx: number, cy: number, r: number, c: RGB): void {
  for (let y = -r; y <= r; y++) {
    for (let x = -r; x <= r; x++) {
      if (x * x + y * y <= r * r) setPixel(cx + x, cy + y, c);
    }
  }
}

function ring(cx: number, cy: number, r: number, c: RGB): void {
  for (let a = 0; a < 360; a += 2) {
    const t = (a * Math.PI) / 180;
    setPixel(Math.round(cx + r * Math.cos(t)), Math.round(cy + r * Math.sin(t)), c);
  }
}

// ---------------------------------------------------------------- 5x7 font
// Each glyph is 7 rows of 5 bits, stored as numbers 0..31 (bit 4 = left pixel).
const FONT: Record<string, number[]> = {
  A: [0x0e, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x11],
  B: [0x1e, 0x11, 0x11, 0x1e, 0x11, 0x11, 0x1e],
  C: [0x0e, 0x11, 0x10, 0x10, 0x10, 0x11, 0x0e],
  D: [0x1e, 0x11, 0x11, 0x11, 0x11, 0x11, 0x1e],
  E: [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x1f],
  F: [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x10],
  G: [0x0e, 0x11, 0x10, 0x17, 0x11, 0x11, 0x0f],
  H: [0x11, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x11],
  I: [0x0e, 0x04, 0x04, 0x04, 0x04, 0x04, 0x0e],
  J: [0x07, 0x02, 0x02, 0x02, 0x02, 0x12, 0x0c],
  K: [0x11, 0x12, 0x14, 0x18, 0x14, 0x12, 0x11],
  L: [0x10, 0x10, 0x10, 0x10, 0x10, 0x10, 0x1f],
  M: [0x11, 0x1b, 0x15, 0x15, 0x11, 0x11, 0x11],
  N: [0x11, 0x19, 0x15, 0x13, 0x11, 0x11, 0x11],
  O: [0x0e, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e],
  P: [0x1e, 0x11, 0x11, 0x1e, 0x10, 0x10, 0x10],
  Q: [0x0e, 0x11, 0x11, 0x11, 0x15, 0x12, 0x0d],
  R: [0x1e, 0x11, 0x11, 0x1e, 0x14, 0x12, 0x11],
  S: [0x0f, 0x10, 0x10, 0x0e, 0x01, 0x01, 0x1e],
  T: [0x1f, 0x04, 0x04, 0x04, 0x04, 0x04, 0x04],
  U: [0x11, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e],
  V: [0x11, 0x11, 0x11, 0x11, 0x11, 0x0a, 0x04],
  W: [0x11, 0x11, 0x11, 0x15, 0x15, 0x1b, 0x11],
  X: [0x11, 0x11, 0x0a, 0x04, 0x0a, 0x11, 0x11],
  Y: [0x11, 0x11, 0x0a, 0x04, 0x04, 0x04, 0x04],
  Z: [0x1f, 0x01, 0x02, 0x04, 0x08, 0x10, 0x1f],
  "0": [0x0e, 0x11, 0x13, 0x15, 0x19, 0x11, 0x0e],
  "1": [0x04, 0x0c, 0x04, 0x04, 0x04, 0x04, 0x0e],
  "2": [0x0e, 0x11, 0x01, 0x06, 0x08, 0x10, 0x1f],
  "3": [0x1f, 0x02, 0x04, 0x02, 0x01, 0x11, 0x0e],
  "4": [0x02, 0x06, 0x0a, 0x12, 0x1f, 0x02, 0x02],
  "5": [0x1f, 0x10, 0x1e, 0x01, 0x01, 0x11, 0x0e],
  "6": [0x06, 0x08, 0x10, 0x1e, 0x11, 0x11, 0x0e],
  "7": [0x1f, 0x01, 0x02, 0x04, 0x08, 0x08, 0x08],
  "8": [0x0e, 0x11, 0x11, 0x0e, 0x11, 0x11, 0x0e],
  "9": [0x0e, 0x11, 0x11, 0x0f, 0x01, 0x02, 0x0c],
  " ": [0, 0, 0, 0, 0, 0, 0],
  ".": [0, 0, 0, 0, 0, 0x0c, 0x0c],
  ",": [0, 0, 0, 0, 0x0c, 0x04, 0x08],
  ":": [0, 0x0c, 0x0c, 0, 0x0c, 0x0c, 0],
  ";": [0, 0x0c, 0x0c, 0, 0x0c, 0x04, 0x08],
  "'": [0x04, 0x04, 0x08, 0, 0, 0, 0],
  "-": [0, 0, 0, 0x0e, 0, 0, 0],
  "(": [0x02, 0x04, 0x08, 0x08, 0x08, 0x04, 0x02],
  ")": [0x08, 0x04, 0x02, 0x02, 0x02, 0x04, 0x08],
  "%": [0x19, 0x1a, 0x02, 0x04, 0x08, 0x0b, 0x13],
  $: [0x04, 0x0f, 0x14, 0x0e, 0x05, 0x1e, 0x04],
  "/": [0x01, 0x02, 0x02, 0x04, 0x08, 0x08, 0x10],
  "!": [0x04, 0x04, 0x04, 0x04, 0x04, 0x00, 0x04],
  "?": [0x0e, 0x11, 0x01, 0x06, 0x04, 0x00, 0x04],
  "&": [0x0c, 0x12, 0x14, 0x08, 0x15, 0x12, 0x0d],
  "+": [0, 0x04, 0x04, 0x1f, 0x04, 0x04, 0],
  "=": [0, 0, 0x1f, 0, 0x1f, 0, 0],
  "*": [0, 0x15, 0x0e, 0x1f, 0x0e, 0x15, 0],
  "#": [0x0a, 0x0a, 0x1f, 0x0a, 0x1f, 0x0a, 0x0a],
  '"': [0x0a, 0x0a, 0, 0, 0, 0, 0],
};

function textWidth(text: string, scale: number): number {
  return text.length * 6 * scale - scale;
}

function drawText(text: string, x: number, y: number, scale: number, c: RGB): void {
  const upper = text.toUpperCase();
  for (let ci = 0; ci < upper.length; ci++) {
    const glyph = FONT[upper[ci]] ?? FONT[" "];
    for (let row = 0; row < 7; row++) {
      for (let col = 0; col < 5; col++) {
        if ((glyph[row] >> (4 - col)) & 1) {
          fillRect(x + ci * 6 * scale + col * scale, y + row * scale, scale, scale, c);
        }
      }
    }
  }
}

function drawTextCentered(text: string, cx: number, y: number, scale: number, c: RGB): void {
  drawText(text, cx - Math.floor(textWidth(text, scale) / 2), y, scale, c);
}

// Word-wrap plain text to a pixel width; returns lines.
function wrapText(text: string, maxWidth: number, scale: number): string[] {
  const words = text.split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const next = cur === "" ? w : cur + " " + w;
    if (textWidth(next, scale) <= maxWidth) {
      cur = next;
    } else {
      if (cur !== "") lines.push(cur);
      cur = w;
    }
  }
  if (cur !== "") lines.push(cur);
  return lines;
}

function drawParagraph(text: string, x: number, y: number, maxWidth: number, scale: number, c: RGB, lineGap: number): number {
  const lines = wrapText(text, maxWidth, scale);
  for (let i = 0; i < lines.length; i++) {
    drawText(lines[i], x, y + i * (7 * scale + lineGap), scale, c);
  }
  return y + lines.length * (7 * scale + lineGap);
}

function hRule(x: number, y: number, w: number, thickness: number, c: RGB): void {
  fillRect(x, y, w, thickness, c);
}

function box(x: number, y: number, w: number, h: number, border: RGB): void {
  fillRect(x, y, w, 2, border);
  fillRect(x, y + h - 2, w, 2, border);
  fillRect(x, y, 2, h, border);
  fillRect(x + w - 2, y, 2, h, border);
}

// ---------------------------------------------------------------- PNG encoder
const CRC_TABLE: number[] = (() => {
  const table: number[] = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePNG(): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type: truecolour RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const raw = Buffer.alloc(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 3)] = 0; // filter: none
    raw.set(px.subarray(y * W * 3, (y + 1) * W * 3), y * (1 + W * 3) + 1);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", idat),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------- the page
function drawFrontPage(): void {
  fillRect(0, 0, W, H, PAPER);

  // Masthead.
  fillRect(0, 0, W, 10, RED);
  fillRect(0, 10, W, 128, NAVY);
  drawTextCentered("THE WORLD IN ONE DAY", 512, 30, 5, WHITE);
  drawTextCentered("FRIDAY 4 DECEMBER 2026", 512, 82, 3, GOLD);
  fillRect(212, 118, 600, 2, GOLD);

  // ---- Lead story: Nvidia Senate grilling.
  const leadY = 156;
  box(28, leadY, 968, 268, INK);
  drawText("WASHINGTON - TECH & POLITICS", 48, leadY + 18, 2, RED);
  drawText("NVIDIA CHIEF", 48, leadY + 52, 4, INK);
  drawText("GRILLED BY SENATE", 48, leadY + 88, 4, INK);
  drawParagraph(
    "JENSEN HUANG FACES HOURS OF BIPARTISAN QUESTIONS OVER AI CHIPS REACHING CHINA. THE SENATE PANEL VOTES TO SUBPOENA COMMERCE SECRETARY LUTNICK.",
    48, leadY + 138, 640, 2, INK, 6,
  );
  // Chip pictogram on the right of the lead story.
  fillRect(752, leadY + 52, 200, 150, NAVY);
  for (let i = 0; i < 5; i++) {
    fillRect(764 + i * 38, leadY + 40, 8, 12, GOLD);
    fillRect(764 + i * 38, leadY + 202, 8, 12, GOLD);
    fillRect(740, leadY + 64 + i * 30, 12, 8, GOLD);
    fillRect(952, leadY + 64 + i * 30, 12, 8, GOLD);
  }
  fillRect(788, leadY + 88, 128, 78, PALE_BLUE);
  drawTextCentered("AI", 852, leadY + 96, 6, NAVY);
  drawTextCentered("AI CHIPS AT THE CENTRE", 852, leadY + 224, 2, GREY);

  // ---- Middle row: Bitcoin, India.
  const midY = 444;
  const midH = 246;
  // Bitcoin.
  box(28, midY, 472, midH, INK);
  drawText("MARKETS", 48, midY + 16, 2, RED);
  fillCircle(452, midY + 34, 22, GOLD);
  drawText("B", 444, midY + 20, 2, NAVY);
  drawText("BITCOIN SINKS", 48, midY + 48, 3, INK);
  drawText("BELOW $51,000", 48, midY + 78, 3, INK);
  drawParagraph(
    "DOWN MORE THAN 14% TO ITS LOWEST IN OVER TWO YEARS AS QUANTUM FEARS SHAKE CRYPTO.",
    48, midY + 126, 432, 2, INK, 6,
  );
  // India.
  box(524, midY, 472, midH, INK);
  drawText("INDIA", 544, midY + 16, 2, RED);
  for (let i = 0; i < 3; i++) fillRect(920 + i * 20, midY + 18, 10, 26, TEAL);
  fillRect(912, midY + 12, 76, 4, TEAL);
  drawText("WOMEN'S QUOTA", 544, midY + 48, 3, INK);
  drawText("BILLS PASS", 544, midY + 78, 3, INK);
  drawParagraph(
    "RAJYA SABHA VOTES 177-65 FOR DELIMITATION AND WOMEN'S RESERVATION BILLS.",
    544, midY + 126, 432, 2, INK, 6,
  );

  // ---- Bottom row: three stories.
  const botY = 710;
  const botH = 226;
  const colW = 312;
  const cols = [28, 356, 684];
  for (const x of cols) box(x, botY, colW, botH, INK);

  drawText("DIPLOMACY", 48, botY + 16, 2, RED);
  drawText("UAE QUITS SUDAN", 48, botY + 48, 2, INK);
  drawText("PEACE QUAD", 48, botY + 72, 2, INK);
  drawParagraph(
    "ABU DHABI LEAVES THE GROUP SEEKING AN END TO SUDAN'S WAR, CITING DIFFERENCES OVER PEACE.",
    48, botY + 108, 272, 2, INK, 6,
  );

  drawText("DISASTER", 376, botY + 16, 2, RED);
  drawText("QUAKES SHAKE", 376, botY + 48, 2, INK);
  drawText("ROMANIA, TURKEY", 376, botY + 72, 2, INK);
  drawParagraph(
    "A 4.8 QUAKE HITS ROMANIA, FELT IN UKRAINE. A 5.5 QUAKE STRIKES TURKEY'S CORUM PROVINCE.",
    376, botY + 108, 272, 2, INK, 6,
  );
  // (No pictogram here: the body text fills the box to its foot.)

  drawText("SPORT", 704, botY + 16, 2, RED);
  drawText("GUKESH DRAWS", 704, botY + 48, 2, INK);
  drawText("GAME 7", 704, botY + 72, 2, INK);
  drawParagraph(
    "THE WORLD CHESS CHAMPION HOLDS SINDAROV IN GENEVA. THE TITLE MATCH STAYS LEVEL.",
    704, botY + 108, 272, 2, INK, 6,
  );
  // (No pictogram here: the body text fills the box to its foot.)

  // ---- Footer ticker.
  fillRect(0, 956, W, 68, NAVY);
  drawTextCentered("ALSO TODAY: RBI DECIDES ON RATES - US JOBS REPORT DUE", 512, 968, 2, WHITE);
  drawTextCentered("UN SEEKS $2.8BN FOR HORN OF AFRICA - KIM ENDS CHINA VISIT - EL NINO TO PEAK", 512, 996, 2, GOLD);
}

function main(): void {
  drawFrontPage();
  const png = encodePNG();
  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, "entry.png");
  fs.writeFileSync(outPath, png);
  console.log(`wrote ${outPath} (${png.length} bytes, ${W}x${H})`);
}

main();
