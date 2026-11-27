import fs from 'fs';
import path from 'path';
import zlib from 'zlib';

function crc32(buf) {
  const table = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      if (c & 1) c = 0xedb88320 ^ (c >>> 1);
      else c = c >>> 1;
    }
    table[n] = c;
  }

  let crc = 0 ^ -1;
  for (let i = 0; i < buf.length; i++) {
    crc = (crc >>> 8) ^ table[(crc ^ buf[i]) & 0xff];
  }
  return (crc ^ -1) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  const crcVal = crc32(Buffer.concat([typeBuf, data]));
  crcBuf.writeUInt32BE(crcVal, 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

// Signed distance to segment AB
function distToSegment(px, py, ax, ay, bx, by) {
  const pax = px - ax;
  const pay = py - ay;
  const bax = bx - ax;
  const bay = by - ay;
  const lenSq = bax * bax + bay * bay;
  const h = lenSq > 0 ? clamp01((pax * bax + pay * bay) / lenSq) : 0;
  const dx = pax - bax * h;
  const dy = pay - bay * h;
  return Math.sqrt(dx * dx + dy * dy);
}

// Signed distance to centered axis-aligned rounded box (half-sizes hx, hy, corner radius r)
function sdRoundedBox(px, py, cx, cy, hx, hy, r) {
  const qx = Math.abs(px - cx) - hx + r;
  const qy = Math.abs(py - cy) - hy + r;
  const outX = Math.max(qx, 0);
  const outY = Math.max(qy, 0);
  return Math.sqrt(outX * outX + outY * outY) + Math.min(Math.max(qx, qy), 0) - r;
}

// Signed distance to centered diamond (|x| + |y| <= radius)
function sdDiamond(px, py, cx, cy, radius) {
  const dx = Math.abs(px - cx);
  const dy = Math.abs(py - cy);
  return (dx + dy - radius) * Math.SQRT1_2;
}

// Point-in-triangle check for hourglass interior fill
function pointInTriangle(px, py, ax, ay, bx, by, cx, cy) {
  const d1 = (px - bx) * (ay - by) - (ax - bx) * (py - by);
  const d2 = (px - cx) * (by - cy) - (bx - cx) * (py - cy);
  const d3 = (px - ax) * (cy - ay) - (cx - ax) * (py - ay);
  const hasNeg = d1 < 0 || d2 < 0 || d3 < 0;
  const hasPos = d1 > 0 || d2 > 0 || d3 > 0;
  return !(hasNeg && hasPos);
}

function blendOver(bgR, bgG, bgB, bgA, fgR, fgG, fgB, alpha) {
  const a = clamp01(alpha);
  const inv = 1 - a;
  return [
    bgR * inv + fgR * a,
    bgG * inv + fgG * a,
    bgB * inv + fgB * a,
    bgA + (1 - bgA) * a,
  ];
}

/**
 * Renders the BANKgame "Time Core" vector emblem at arbitrary PNG size
 * matching public/icon.svg and src/components/TimeCoreLogo.tsx.
 */
function createTimeCorePng(width, height, options = {}) {
  const { isMaskable = false, opaqueBackground = false } = options;
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // 8-bit depth
  ihdr[9] = 6; // RGBA color type
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const ihdrChunk = makeChunk('IHDR', ihdr);

  const rowSize = 1 + width * 4;
  const rawData = Buffer.alloc(rowSize * height);

  // Normalized 512x512 coordinate space; maskable icons keep artwork inside safe zone (~76%)
  const artworkScale = isMaskable ? 0.78 : 1.0;

  for (let y = 0; y < height; y++) {
    const rowOffset = y * rowSize;
    rawData[rowOffset] = 0;

    for (let x = 0; x < width; x++) {
      const pxOffset = rowOffset + 1 + x * 4;

      // Pixel in 0..512 canvas space
      const u = ((x + 0.5) / width) * 512;
      const v = ((y + 0.5) / height) * 512;
      const aa = 512 / width;

      // Base container shape (#07080a rounded square or full-bleed maskable)
      let r = 7;
      let g = 8;
      let b = 10;
      let a = 1;

      if (!isMaskable && !opaqueBackground) {
        const boxSd = sdRoundedBox(u, v, 256, 256, 250, 250, 114);
        const mask = 1 - smoothstep(-aa, aa, boxSd);
        a = mask;

        // Subtle outer border (#18181b) inside rounded square
        const borderSd = Math.abs(sdRoundedBox(u, v, 256, 256, 236, 236, 102)) - 2.2;
        const borderAlpha = (1 - smoothstep(-aa, aa, borderSd)) * 0.9 * mask;
        [r, g, b, a] = blendOver(r, g, b, a, 28, 30, 36, borderAlpha);
      }

      if (a > 0.002) {
        // Map u, v into scaled Time Core artwork coordinates around center (256, 256)
        const ax = (u - 256) / artworkScale + 256;
        const ay = (v - 256) / artworkScale + 256;
        const artAa = aa / artworkScale;

        const dx = ax - 256;
        const dy = ay - 256;
        const dist = Math.sqrt(dx * dx + dy * dy);

        // 1. Ambient Core Radial Glow (#34d399 -> #10b981 -> transparent)
        if (dist < 210) {
          const t = clamp01(dist / 210);
          const glowAlpha =
            t < 0.55
              ? (0.42 * (1 - t / 0.55) + 0.1 * (t / 0.55)) * a
              : 0.1 * (1 - (t - 0.55) / 0.45) * a;
          [r, g, b] = blendOver(r, g, b, 1, 52, 211, 153, glowAlpha);
        }

        // 2. Inner faint orbital track (r = 154)
        const innerRingDist = Math.abs(dist - 154) - 1.5;
        if (innerRingDist < artAa * 2) {
          const ringAlpha = (1 - smoothstep(-artAa, artAa, innerRingDist)) * 0.12 * a;
          [r, g, b] = blendOver(r, g, b, 1, 228, 228, 231, ringAlpha);
        }

        // 3. Outer dashed emerald orbital progression ring (r = 180)
        const outerRingDist = Math.abs(dist - 180) - 3.0;
        if (outerRingDist < artAa * 2) {
          const angle = ((Math.atan2(dy, dx) + Math.PI / 2) + Math.PI * 2) % (Math.PI * 2);
          // Smooth gap near the top node + clean dashed arc segments
          const deg = (angle * 180) / Math.PI;
          const inGap =
            (deg > 346 || deg < 14) ||
            (deg > 72 && deg < 88) ||
            (deg > 170 && deg < 190) ||
            (deg > 272 && deg < 288);
          if (!inGap) {
            const orbitAlpha = (1 - smoothstep(-artAa, artAa, outerRingDist)) * 0.36 * a;
            [r, g, b] = blendOver(r, g, b, 1, 52, 211, 153, orbitAlpha);
          }
        }

        // Orbital Progression Node dot at top (256, 76)
        const nodeDist = Math.sqrt((ax - 256) * (ax - 256) + (ay - 76) * (ay - 76)) - 10;
        if (nodeDist < artAa * 2) {
          const nodeAlpha = (1 - smoothstep(-artAa, artAa, nodeDist)) * a;
          [r, g, b] = blendOver(r, g, b, 1, 110, 231, 183, nodeAlpha);
        }

        // 4. Achievement Diamond Frame (points: 256,96 -> 416,256 -> 256,416 -> 96,256)
        const diamondSd = Math.abs(sdDiamond(ax, ay, 256, 256, 160)) - 4.5;
        if (diamondSd < artAa * 2) {
          const diaAlpha = (1 - smoothstep(-artAa, artAa, diamondSd)) * 0.9 * a;
          [r, g, b] = blendOver(r, g, b, 1, 228, 228, 231, diaAlpha);
        }

        // Subtle vertical axis ticks matching TimeCoreLogo
        const topTick = distToSegment(ax, ay, 256, 94, 256, 130) - 2.4;
        const botTick = distToSegment(ax, ay, 256, 382, 256, 418) - 2.4;
        const tickDist = Math.min(topTick, botTick);
        if (tickDist < artAa * 2) {
          const tickAlpha = (1 - smoothstep(-artAa, artAa, tickDist)) * 0.55 * a;
          [r, g, b] = blendOver(r, g, b, 1, 52, 211, 153, tickAlpha);
        }

        // 5. Precision Hourglass Geometry:
        //    (176,154) -> (336,154) -> (256,256) -> (336,358) -> (176,358) -> (256,256)
        const insideTopTri = pointInTriangle(ax, ay, 176, 154, 336, 154, 256, 256);
        const insideBotTri = pointInTriangle(ax, ay, 176, 358, 336, 358, 256, 256);
        if (insideTopTri || insideBotTri) {
          [r, g, b] = blendOver(r, g, b, 1, 16, 185, 129, 0.1 * a);
        }

        const hgDist = Math.min(
          distToSegment(ax, ay, 176, 154, 336, 154),
          distToSegment(ax, ay, 336, 154, 176, 358),
          distToSegment(ax, ay, 176, 358, 336, 358),
          distToSegment(ax, ay, 336, 358, 176, 154)
        ) - 5.6;
        if (hgDist < artAa * 2) {
          const gradT = clamp01(((ax - 176) + (ay - 154)) / (160 + 204));
          const hgR = 167 * (1 - gradT) + 5 * gradT;
          const hgG = 243 * (1 - gradT) + 150 * gradT;
          const hgB = 208 * (1 - gradT) + 105 * gradT;
          const hgAlpha = (1 - smoothstep(-artAa, artAa, hgDist)) * a;
          [r, g, b] = blendOver(r, g, b, 1, hgR, hgG, hgB, hgAlpha);
        }

        // 6. Center Diamond Chamber (#07090b fill, #6ee7b7 stroke)
        const coreDiamondSd = sdDiamond(ax, ay, 256, 256, 44);
        if (coreDiamondSd < artAa * 2) {
          const chamberFillAlpha = (1 - smoothstep(-artAa, artAa, coreDiamondSd)) * a;
          [r, g, b] = blendOver(r, g, b, 1, 7, 9, 11, chamberFillAlpha);
        }
        const coreDiamondStrokeSd = Math.abs(coreDiamondSd) - 3.8;
        if (coreDiamondStrokeSd < artAa * 2) {
          const chamberStrokeAlpha = (1 - smoothstep(-artAa, artAa, coreDiamondStrokeSd)) * a;
          [r, g, b] = blendOver(r, g, b, 1, 110, 231, 183, chamberStrokeAlpha);
        }

        // 7. Luminous Emerald Core & Bright Specular Center
        const coreOrbSd = dist - 15;
        if (coreOrbSd < artAa * 2) {
          const orbAlpha = (1 - smoothstep(-artAa, artAa, coreOrbSd)) * a;
          [r, g, b] = blendOver(r, g, b, 1, 52, 211, 153, orbAlpha);
        }
        const coreSpecSd = dist - 6.5;
        if (coreSpecSd < artAa * 2) {
          const specAlpha = (1 - smoothstep(-artAa, artAa, coreSpecSd)) * a;
          [r, g, b] = blendOver(r, g, b, 1, 236, 253, 245, specAlpha);
        }
      }

      rawData[pxOffset] = Math.round(clamp01(r / 255) * 255);
      rawData[pxOffset + 1] = Math.round(clamp01(g / 255) * 255);
      rawData[pxOffset + 2] = Math.round(clamp01(b / 255) * 255);
      rawData[pxOffset + 3] = Math.round(clamp01(a) * 255);
    }
  }

  const compressedData = zlib.deflateSync(rawData);
  const idatChunk = makeChunk('IDAT', compressedData);
  const iendChunk = makeChunk('IEND', Buffer.alloc(0));

  return Buffer.concat([signature, ihdrChunk, idatChunk, iendChunk]);
}

const publicDir = path.resolve('public');
if (!fs.existsSync(publicDir)) {
  fs.mkdirSync(publicDir, { recursive: true });
}

fs.writeFileSync(path.join(publicDir, 'pwa-192x192.png'), createTimeCorePng(192, 192));
fs.writeFileSync(path.join(publicDir, 'pwa-512x512.png'), createTimeCorePng(512, 512));
fs.writeFileSync(
  path.join(publicDir, 'pwa-maskable-512x512.png'),
  createTimeCorePng(512, 512, { isMaskable: true, opaqueBackground: true })
);
fs.writeFileSync(
  path.join(publicDir, 'apple-touch-icon.png'),
  createTimeCorePng(180, 180, { opaqueBackground: true })
);

console.log('Time Core PWA PNG icons generated successfully in public/');
