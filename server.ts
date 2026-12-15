import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const CACHE_DIR = path.resolve(__dirname, '.cache', 'assets');
fs.mkdirSync(CACHE_DIR, { recursive: true });

const REMOTE_ASSETS: Record<string, { file: string; url: string }> = {
  f40: {
    file: 'f40.glb',
    url: 'https://github.com/iloveplains-ux/Car/releases/download/car1/lb-works_ferrari_f40__www.vecarz.com.glb',
  },
  pine_tree: {
    file: 'pine_tree.glb',
    url: 'https://raw.githubusercontent.com/iloveplains-ux/Car/main/pine_tree%20(2).glb',
  },
  spruce: {
    file: 'spruce.glb',
    url: 'https://raw.githubusercontent.com/iloveplains-ux/Car/main/spruce.glb',
  },
  sakura: {
    file: 'sakura.glb',
    url: 'https://raw.githubusercontent.com/iloveplains-ux/Car/main/sakura.glb',
  },
  bamboo_bush: {
    file: 'bamboo_bush.glb',
    url: 'https://raw.githubusercontent.com/iloveplains-ux/Car/main/bamboo_bush.glb',
  },
  birch_tree: {
    file: 'birch_tree.glb',
    url: 'https://raw.githubusercontent.com/iloveplains-ux/Car/main/birch_tree.glb',
  },
};

const inFlightDownloads = new Map<string, Promise<string>>();

async function ensureCachedAsset(key: string): Promise<string> {
  const entry = REMOTE_ASSETS[key];
  if (!entry) {
    throw new Error(`Unknown asset key: ${key}`);
  }
  const localPath = path.join(CACHE_DIR, entry.file);
  if (fs.existsSync(localPath) && fs.statSync(localPath).size > 1024) {
    return localPath;
  }

  const existing = inFlightDownloads.get(key);
  if (existing) return existing;

  const downloadPromise = (async () => {
    const tmpPath = `${localPath}.tmp`;
    const res = await fetch(entry.url, { redirect: 'follow' });
    if (!res.ok || !res.body) {
      throw new Error(`Failed to fetch ${entry.url}: ${res.status} ${res.statusText}`);
    }
    const arrayBuffer = await res.arrayBuffer();
    fs.writeFileSync(tmpPath, Buffer.from(arrayBuffer));
    fs.renameSync(tmpPath, localPath);
    return localPath;
  })();

  inFlightDownloads.set(key, downloadPromise);
  try {
    return await downloadPromise;
  } finally {
    inFlightDownloads.delete(key);
  }
}

function sendGlbFile(filePath: string, res: express.Response) {
  const stat = fs.statSync(filePath);
  res.setHeader('Content-Type', 'model/gltf-binary');
  res.setHeader('Content-Length', String(stat.size));
  res.setHeader('Cache-Control', 'public, max-age=86400');
  fs.createReadStream(filePath).pipe(res);
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.get('/api/assets/f40/meta', async (_req, res) => {
    try {
      const filePath = await ensureCachedAsset('f40');
      const stat = fs.statSync(filePath);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.json({ size: stat.size, chunkSize: 8 * 1024 * 1024 });
    } catch (err) {
      console.error('Error getting f40 meta:', err);
      res.status(502).json({ error: 'Unable to load Ferrari F40 metadata' });
    }
  });

  app.get('/api/assets/f40/chunk', async (req, res) => {
    try {
      const filePath = await ensureCachedAsset('f40');
      const stat = fs.statSync(filePath);
      const start = Math.max(0, Number(req.query.start ?? 0));
      const requestedEnd = Number(req.query.end ?? stat.size - 1);
      const maxSlice = 10 * 1024 * 1024;
      const end = Math.min(stat.size - 1, start + maxSlice - 1, requestedEnd);

      if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= stat.size) {
        res.status(400).json({ error: 'Invalid byte range' });
        return;
      }

      const len = end - start + 1;
      res.setHeader('Content-Type', 'application/octet-stream');
      res.setHeader('Content-Length', String(len));
      res.setHeader('Cache-Control', 'public, max-age=86400');
      fs.createReadStream(filePath, { start, end }).pipe(res);
    } catch (err) {
      console.error('Error serving f40 chunk:', err);
      res.status(502).json({ error: 'Unable to load Ferrari F40 chunk' });
    }
  });

  app.get('/api/assets/f40.glb', async (req, res) => {
    try {
      const filePath = await ensureCachedAsset('f40');
      const stat = fs.statSync(filePath);
      const range = req.headers.range;
      if (range) {
        const match = /bytes=(\d+)-(\d*)/.exec(range);
        if (match) {
          const start = Number(match[1]);
          const end = match[2] ? Math.min(stat.size - 1, Number(match[2])) : stat.size - 1;
          res.status(206);
          res.setHeader('Content-Range', `bytes ${start}-${end}/${stat.size}`);
          res.setHeader('Accept-Ranges', 'bytes');
          res.setHeader('Content-Type', 'model/gltf-binary');
          res.setHeader('Content-Length', String(end - start + 1));
          fs.createReadStream(filePath, { start, end }).pipe(res);
          return;
        }
      }
      sendGlbFile(filePath, res);
    } catch (err) {
      console.error('Error serving f40.glb:', err);
      res.status(502).json({ error: 'Unable to load Ferrari F40 asset' });
    }
  });

  app.get('/api/assets/trees/:name', async (req, res) => {
    const cleanName = req.params.name.replace(/\.glb$/i, '');
    if (!REMOTE_ASSETS[cleanName] || cleanName === 'f40') {
      res.status(404).json({ error: 'Unknown tree model' });
      return;
    }
    try {
      const filePath = await ensureCachedAsset(cleanName);
      sendGlbFile(filePath, res);
    } catch (err) {
      console.error(`Error serving tree ${cleanName}:`, err);
      res.status(502).json({ error: `Unable to load tree asset ${cleanName}` });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Rosso Touge F40 server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
