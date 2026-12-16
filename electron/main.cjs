const { app, BrowserWindow, Menu, shell } = require('electron');
const http = require('http');
const fs = require('fs');
const path = require('path');

const APP_NAME = 'Rosso Touge F40';
app.setName(APP_NAME);

// Ensure smooth 120Hz physics & WebAudio playback in desktop runtime
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

const REMOTE_ASSETS = {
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

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.wasm': 'application/wasm',
};

const inFlightDownloads = new Map();
let localServer = null;
let mainWindow = null;

function getCacheDir() {
  const dir = path.join(app.getPath('userData'), 'assets-cache');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

async function ensureCachedAsset(key) {
  const entry = REMOTE_ASSETS[key];
  if (!entry) {
    throw new Error(`Unknown asset key: ${key}`);
  }

  // Check optional pre-bundled offline cache in resources/assets-cache first
  if (process.resourcesPath) {
    const bundledPath = path.join(process.resourcesPath, 'assets-cache', entry.file);
    if (fs.existsSync(bundledPath) && fs.statSync(bundledPath).size > 1024) {
      return bundledPath;
    }
  }

  const cacheDir = getCacheDir();
  const localPath = path.join(cacheDir, entry.file);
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

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'public, max-age=86400',
  });
  res.end(body);
}

function sendGlbFile(filePath, req, res) {
  const stat = fs.statSync(filePath);
  const range = req.headers.range;
  if (range) {
    const match = /bytes=(\d+)-(\d*)/.exec(range);
    if (match) {
      const start = Number(match[1]);
      const end = match[2] ? Math.min(stat.size - 1, Number(match[2])) : stat.size - 1;
      if (start <= end && start < stat.size) {
        res.writeHead(206, {
          'Content-Range': `bytes ${start}-${end}/${stat.size}`,
          'Accept-Ranges': 'bytes',
          'Content-Type': 'model/gltf-binary',
          'Content-Length': String(end - start + 1),
        });
        fs.createReadStream(filePath, { start, end }).pipe(res);
        return;
      }
    }
  }
  res.writeHead(200, {
    'Content-Type': 'model/gltf-binary',
    'Content-Length': String(stat.size),
    'Cache-Control': 'public, max-age=86400',
  });
  fs.createReadStream(filePath).pipe(res);
}

function startDesktopServer() {
  const distDir = path.resolve(__dirname, '..', 'dist');

  return new Promise((resolve, reject) => {
    const server = http.createServer(async (req, res) => {
      try {
        const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
        const pathname = decodeURIComponent(reqUrl.pathname);

        if (pathname === '/api/assets/f40/meta') {
          try {
            const filePath = await ensureCachedAsset('f40');
            const stat = fs.statSync(filePath);
            sendJson(res, 200, { size: stat.size, chunkSize: 8 * 1024 * 1024 });
          } catch (err) {
            console.error('Error loading f40 meta:', err);
            sendJson(res, 502, { error: 'Unable to load Ferrari F40 metadata. Check internet connection for initial model download.' });
          }
          return;
        }

        if (pathname === '/api/assets/f40/chunk') {
          try {
            const filePath = await ensureCachedAsset('f40');
            const stat = fs.statSync(filePath);
            const start = Math.max(0, Number(reqUrl.searchParams.get('start') ?? 0));
            const requestedEnd = Number(reqUrl.searchParams.get('end') ?? stat.size - 1);
            const maxSlice = 10 * 1024 * 1024;
            const end = Math.min(stat.size - 1, start + maxSlice - 1, requestedEnd);

            if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= stat.size) {
              sendJson(res, 400, { error: 'Invalid byte range' });
              return;
            }

            const len = end - start + 1;
            res.writeHead(200, {
              'Content-Type': 'application/octet-stream',
              'Content-Length': String(len),
              'Cache-Control': 'public, max-age=86400',
            });
            fs.createReadStream(filePath, { start, end }).pipe(res);
          } catch (err) {
            console.error('Error serving f40 chunk:', err);
            sendJson(res, 502, { error: 'Unable to load Ferrari F40 chunk' });
          }
          return;
        }

        if (pathname === '/api/assets/f40.glb') {
          try {
            const filePath = await ensureCachedAsset('f40');
            sendGlbFile(filePath, req, res);
          } catch (err) {
            console.error('Error serving f40.glb:', err);
            sendJson(res, 502, { error: 'Unable to load Ferrari F40 asset' });
          }
          return;
        }

        if (pathname.startsWith('/api/assets/trees/')) {
          const rawName = pathname.slice('/api/assets/trees/'.length);
          const cleanName = rawName.replace(/\.glb$/i, '');
          if (!REMOTE_ASSETS[cleanName] || cleanName === 'f40') {
            sendJson(res, 404, { error: 'Unknown tree model' });
            return;
          }
          try {
            const filePath = await ensureCachedAsset(cleanName);
            sendGlbFile(filePath, req, res);
          } catch (err) {
            console.error(`Error serving tree ${cleanName}:`, err);
            sendJson(res, 502, { error: `Unable to load tree asset ${cleanName}` });
          }
          return;
        }

        // Static file serving from dist/
        const safeRel = path.normalize(pathname).replace(/^([.][.][/\\])+/, '').replace(/^[/\\]+/, '');
        let targetPath = path.join(distDir, safeRel || 'index.html');

        if (!fs.existsSync(targetPath) || fs.statSync(targetPath).isDirectory()) {
          targetPath = path.join(distDir, 'index.html');
        }

        const ext = path.extname(targetPath).toLowerCase();
        const contentType = MIME_TYPES[ext] || 'application/octet-stream';
        const data = fs.readFileSync(targetPath);
        res.writeHead(200, {
          'Content-Type': contentType,
          'Content-Length': String(data.length),
        });
        res.end(data);
      } catch (err) {
        console.error('Desktop server error:', err);
        res.writeHead(500);
        res.end('Internal Server Error');
      }
    });

    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, port: addr.port });
    });
  });
}

function getWindowIconPath() {
  const candidates =
    process.platform === 'darwin'
      ? [
          path.join(__dirname, '..', 'build', 'icon.png'),
          path.join(__dirname, '..', 'dist', 'icon-512.png'),
        ]
      : [
          path.join(__dirname, '..', 'build', 'icon.ico'),
          path.join(__dirname, '..', 'build', 'icon-square.png'),
          path.join(__dirname, '..', 'dist', 'icon-512.png'),
        ];

  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return undefined;
}

function setupApplicationMenu() {
  if (process.platform === 'darwin') {
    const template = [
      {
        label: APP_NAME,
        submenu: [
          { role: 'about' },
          { type: 'separator' },
          { role: 'hide' },
          { role: 'hideOthers' },
          { role: 'unhide' },
          { type: 'separator' },
          { role: 'quit' },
        ],
      },
      {
        label: 'View',
        submenu: [
          { role: 'togglefullscreen' },
          { role: 'reload' },
          { role: 'forceReload' },
          { type: 'separator' },
          { role: 'toggleDevTools' },
        ],
      },
      {
        label: 'Window',
        submenu: [{ role: 'minimize' }, { role: 'zoom' }, { role: 'close' }],
      },
    ];
    Menu.setApplicationMenu(Menu.buildFromTemplate(template));
  } else {
    Menu.setApplicationMenu(null);
  }
}

async function createWindow() {
  setupApplicationMenu();

  const iconPath = getWindowIconPath();
  if (process.platform === 'darwin' && app.dock && iconPath) {
    try {
      app.dock.setIcon(iconPath);
    } catch {
      // Ignore dock icon error if unsupported
    }
  }

  let startUrl = process.env.ELECTRON_START_URL;
  if (!startUrl) {
    const started = await startDesktopServer();
    localServer = started.server;
    startUrl = `http://127.0.0.1:${started.port}`;
  }

  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 640,
    title: APP_NAME,
    backgroundColor: '#090A0D',
    icon: iconPath,
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      shell.openExternal(url).catch(() => {});
    }
    return { action: 'deny' };
  });

  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type === 'keyDown' && input.key === 'F11' && mainWindow) {
      mainWindow.setFullScreen(!mainWindow.isFullScreen());
      event.preventDefault();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  await mainWindow.loadURL(startUrl);
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    createWindow().catch((err) => {
      console.error('Failed to initialize Electron window:', err);
      app.quit();
    });

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow().catch(() => {});
      }
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });

  app.on('before-quit', () => {
    if (localServer) {
      localServer.close();
      localServer = null;
    }
  });
}
