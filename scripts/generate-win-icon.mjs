import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const outDir = path.join(rootDir, 'desktop-assets');
const src192 = path.join(rootDir, 'public', 'pwa-192x192.png');
const src512 = path.join(rootDir, 'public', 'pwa-512x512.png');
const outPng = path.join(outDir, 'icon.png');
const outIco = path.join(outDir, 'icon.ico');

function readPngDimensions(buf) {
  // Verify PNG signature & IHDR chunk
  const sig = '89504e470d0a1a0a';
  if (buf.subarray(0, 8).toString('hex') !== sig) {
    throw new Error('Invalid PNG file');
  }
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  return { width, height };
}

function buildMultiFramePngIco(pngBuffers) {
  const count = pngBuffers.length;
  const headerSize = 6;
  const dirEntrySize = 16;
  let offset = headerSize + count * dirEntrySize;

  const header = Buffer.alloc(headerSize);
  header.writeUInt16LE(0, 0); // Reserved
  header.writeUInt16LE(1, 2); // Icon type
  header.writeUInt16LE(count, 4);

  const entries = [];
  for (const buf of pngBuffers) {
    const { width, height } = readPngDimensions(buf);
    const entry = Buffer.alloc(dirEntrySize);
    entry.writeUInt8(width >= 256 ? 0 : width, 0);
    entry.writeUInt8(height >= 256 ? 0 : height, 1);
    entry.writeUInt8(0, 2); // Color count
    entry.writeUInt8(0, 3); // Reserved
    entry.writeUInt16LE(1, 4); // Color planes
    entry.writeUInt16LE(32, 6); // Bits per pixel
    entry.writeUInt32LE(buf.length, 8);
    entry.writeUInt32LE(offset, 12);
    offset += buf.length;
    entries.push(entry);
  }

  return Buffer.concat([header, ...entries, ...pngBuffers]);
}

fs.mkdirSync(outDir, { recursive: true });
const buf192 = fs.readFileSync(src192);
const buf512 = fs.readFileSync(src512);

fs.copyFileSync(src512, outPng);
fs.writeFileSync(outIco, buildMultiFramePngIco([buf192, buf512]));
console.log('Generated desktop-assets/icon.png and desktop-assets/icon.ico');
