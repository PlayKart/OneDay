// src/utils/shareQr.ts
//
// Static QR code for SHARE_URL (https://onee-day.vercel.app/?ref=share).
// Generated once at build time (byte mode, error correction M, version 3) and
// embedded as a module matrix so the card needs no QR dependency and no network
// request at export time. Verified decodable during generation.

import { SHARE_URL } from "./shareCard";

/** QR modules, row-major. "1" = dark module, "0" = light module. */
export const SHARE_QR_MATRIX: readonly string[] = [
  "11111110001000101111101111111",
  "10000010001101011000101000001",
  "10111010110010010010101011101",
  "10111010100101110110001011101",
  "10111010111100001111101011101",
  "10000010111000110100101000001",
  "11111110101010101010101111111",
  "00000000100110110011000000000",
  "10111110011000000100001111100",
  "01100101011001001011111010001",
  "00010110010001111010001110000",
  "01001100000101000001000111010",
  "10111111101100111100100001100",
  "10010001101010001001111110001",
  "00000110101110011010100111100",
  "10111001111000111010110110010",
  "11110111001000001100000001100",
  "10111001010101100001111110101",
  "10101011000011110010010000100",
  "10011101110001001011100100010",
  "10110011101110110110111110111",
  "00000000100000001111100011111",
  "11111110000010011101101011100",
  "10000010101100111001100010011",
  "10111010101100010110111110100",
  "10111010110011101100100001111",
  "10111010101011010101101111110",
  "10000010001100000000111101010",
  "11111110100111011100000100100",
];

export const SHARE_QR_SIZE = SHARE_QR_MATRIX.length;

/** Single SVG path drawing every dark module in a size × size viewBox. */
export function getShareQrPath(matrix: readonly string[] = SHARE_QR_MATRIX): string {
  const parts: string[] = [];
  matrix.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      if (row[x] === "1") {
        const start = x;
        while (x < row.length && row[x] === "1") x += 1;
        parts.push(`M${start} ${y}h${x - start}v1h-${x - start}z`);
      } else {
        x += 1;
      }
    }
  });
  return parts.join("");
}

export const SHARE_QR_PATH = getShareQrPath();

export const SHARE_QR_URL = SHARE_URL;
