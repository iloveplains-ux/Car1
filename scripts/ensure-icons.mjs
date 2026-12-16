import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import png2icons from 'png2icons';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const ICONS_DIR = path.join(ROOT, 'electron', 'icons');
const MAC_ICON = path.join(ICONS_DIR, 'icon.icns');
const WIN_ICON = path.join(ICONS_DIR, 'icon.ico');
const PNG_ICON = path.join(ICONS_DIR, 'icon.png');
const FALLBACK_PNG = path.join(ROOT, 'public', 'icon-512.png');

fs.mkdirSync(ICONS_DIR, { recursive: true });

if (!fs.existsSync(PNG_ICON)) {
  if (!fs.existsSync(FALLBACK_PNG)) {
    throw new Error(`Missing icon source at ${PNG_ICON} and ${FALLBACK_PNG}`);
  }
  fs.copyFileSync(FALLBACK_PNG, PNG_ICON);
}

const pngBuf = fs.readFileSync(PNG_ICON);

if (!fs.existsSync(MAC_ICON)) {
  const icnsBuf = png2icons.createICNS(pngBuf, png2icons.BILINEAR, 0);
  if (!icnsBuf) {
    throw new Error('Failed to generate electron/icons/icon.icns');
  }
  fs.writeFileSync(MAC_ICON, icnsBuf);
  console.log('Generated missing', MAC_ICON);
}

if (!fs.existsSync(WIN_ICON)) {
  const icoSource = fs.existsSync(FALLBACK_PNG) ? fs.readFileSync(FALLBACK_PNG) : pngBuf;
  const icoBuf = png2icons.createICO(icoSource, png2icons.BILINEAR, 0, false);
  if (!icoBuf) {
    throw new Error('Failed to generate electron/icons/icon.ico');
  }
  fs.writeFileSync(WIN_ICON, icoBuf);
  console.log('Generated missing', WIN_ICON);
}

console.log('Desktop icons verified in', ICONS_DIR);
