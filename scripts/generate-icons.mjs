import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import png2icons from 'png2icons';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const SOURCE_ICON = path.join(ROOT, 'public', 'favicon.ico');
const BUILD_DIR = path.join(ROOT, 'build');
const PUBLIC_DIR = path.join(ROOT, 'public');

fs.mkdirSync(BUILD_DIR, { recursive: true });

if (!fs.existsSync(SOURCE_ICON)) {
  throw new Error(`Missing source icon at ${SOURCE_ICON}`);
}

const squarePngPath = path.join(BUILD_DIR, 'icon-square.png');
const macPngPath = path.join(BUILD_DIR, 'icon.png');
const icnsPath = path.join(BUILD_DIR, 'icon.icns');
const icoPath = path.join(BUILD_DIR, 'icon.ico');
const maskPngPath = path.join(BUILD_DIR, '.mac-squircle-mask.png');
const innerRoundedPath = path.join(BUILD_DIR, '.mac-inner.png');

// 1. Convert source image (JPEG/ICO/PNG) to clean 1024x1024 RGBA PNG
execFileSync('convert', [
  SOURCE_ICON,
  '-auto-orient',
  '-resize', '1024x1024^',
  '-gravity', 'center',
  '-extent', '1024x1024',
  '-alpha', 'set',
  `PNG32:${squarePngPath}`,
]);

// 2. Create authentic macOS Dock squircle-padded 1024x1024 PNG (824x824 rounded inner icon + soft drop shadow)
execFileSync('convert', [
  '-size', '824x824',
  'xc:none',
  '-fill', 'white',
  '-draw', 'roundrectangle 0,0 823,823 185,185',
  `PNG32:${maskPngPath}`,
]);

execFileSync('convert', [
  squarePngPath,
  '-resize', '824x824!',
  maskPngPath,
  '-alpha', 'off',
  '-compose', 'CopyOpacity',
  '-composite',
  `PNG32:${innerRoundedPath}`,
]);

execFileSync('convert', [
  innerRoundedPath,
  '(',
  '+clone',
  '-background', 'black',
  '-shadow', '35x16+0+14',
  ')',
  '+swap',
  '-background', 'none',
  '-layers', 'merge',
  '+repage',
  '-gravity', 'center',
  '-extent', '1024x1024',
  `PNG32:${macPngPath}`,
]);

// Cleanup temporary mask files
fs.rmSync(maskPngPath, { force: true });
fs.rmSync(innerRoundedPath, { force: true });

// 3. Generate macOS .icns from the macOS dock-styled PNG
const macPngBuf = fs.readFileSync(macPngPath);
const icnsBuf = png2icons.createICNS(macPngBuf, png2icons.BILINEAR, 0);
if (!icnsBuf) {
  throw new Error('Failed to generate build/icon.icns');
}
fs.writeFileSync(icnsPath, icnsBuf);

// 4. Generate Windows .ico (multi-size) from the full-bleed square PNG
const squarePngBuf = fs.readFileSync(squarePngPath);
const icoBuf = png2icons.createICO(squarePngBuf, png2icons.BILINEAR, 0, false);
if (!icoBuf) {
  throw new Error('Failed to generate build/icon.ico');
}
fs.writeFileSync(icoPath, icoBuf);

// 5. Generate web/browser favicons matching the same artwork
execFileSync('convert', [
  squarePngPath,
  '-resize', '512x512',
  `PNG32:${path.join(PUBLIC_DIR, 'icon-512.png')}`,
]);

execFileSync('convert', [
  squarePngPath,
  '-resize', '180x180',
  `PNG32:${path.join(PUBLIC_DIR, 'apple-touch-icon.png')}`,
]);

console.log('Generated desktop & web icons:', {
  macPng: macPngPath,
  icns: icnsPath,
  ico: icoPath,
  squarePng: squarePngPath,
  web512: path.join(PUBLIC_DIR, 'icon-512.png'),
});
