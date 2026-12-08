const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.PORT) || 8000;
const ROOT_DIR = __dirname;

// Baca .env sederhana (KEY=VALUE) tanpa dependensi tambahan
function loadEnv() {
  try {
    const raw = fs.readFileSync(path.join(ROOT_DIR, '.env'), 'utf8');
    raw.split(/\r?\n/).forEach((line) => {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) return;
      const idx = trimmed.indexOf('=');
      if (idx < 1) return;
      const name = trimmed.slice(0, idx).trim();
      const value = trimmed.slice(idx + 1).trim().replace(/^['"]|['"]$/g, '');
      if (!(name in process.env)) process.env[name] = value;
    });
  } catch (e) {
    // .env tidak ada: lanjut tanpa key
  }
}
loadEnv();

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.manifest': 'application/manifest+json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json; charset=utf-8'
};

function resolveFilePath(requestPath) {
  const cleanPath = requestPath === '/' ? '/index.html' : requestPath;
  const safePath = path.normalize(cleanPath).replace(/^\.+/, '');
  return path.join(ROOT_DIR, safePath);
}

const server = http.createServer((req, res) => {
  const requestUrl = new URL(req.url, `http://${req.headers.host}`);
  // Sajikan key Esri dari environment (tidak ada di source code)
  if (requestUrl.pathname === '/js/esri-key.js') {
    const key = process.env.ESRI_API_KEY || '';
    res.writeHead(200, {
      'Content-Type': 'application/javascript; charset=utf-8',
      'Cache-Control': 'no-store'
    });
    res.end('window.ESRI_API_KEY = ' + JSON.stringify(key) + ';');
    return;
  }

  // Blokir file tersembunyi/rahasia (.env, .git, .bak, dll.)
  const segments = decodeURIComponent(requestUrl.pathname).split(/[\\/]+/);
  if (segments.some((s) => s.startsWith('.') && s !== '') || /\.bak$/i.test(requestUrl.pathname)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('404 - File not found');
    return;
  }

  const filePath = resolveFilePath(requestUrl.pathname);

  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      const fallbackPath = path.join(ROOT_DIR, 'index.html');
      fs.readFile(fallbackPath, (readErr, content) => {
        if (readErr) {
          res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end('404 - File not found');
          return;
        }

        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(content);
      });
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';

    fs.readFile(filePath, (readErr, content) => {
      if (readErr) {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('500 - Internal Server Error');
        return;
      }

      res.writeHead(200, { 'Content-Type': contentType });
      res.end(content);
    });
  });
});

server.listen(PORT, () => {
  console.log(`Server lokal berjalan di http://localhost:${PORT}`);
});
