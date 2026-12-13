'use strict';
// Serves the frontend files (frontend/) from the same server, so the whole app runs on one free domain.
const fs = require('node:fs');
const path = require('node:path');

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.ico': 'image/x-icon', '.webp': 'image/webp',
  '.txt': 'text/plain; charset=utf-8', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json',
};

// pdf.js is loaded from cdnjs when a student uploads a PDF (text is read in the browser).
const CSP = "default-src 'self'; script-src 'self' https://cdnjs.cloudflare.com; worker-src 'self' blob: https://cdnjs.cloudflare.com; " +
  "style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' https://cdnjs.cloudflare.com; " +
  "frame-ancestors 'none'; base-uri 'self'; form-action 'self'";

function createStatic(rootDir) {
  const root = path.resolve(rootDir);
  if (!fs.existsSync(path.join(root, 'index.html'))) return null;

  /** Returns true when the request was answered with a file. */
  return async function serve(req, res, pathname) {
    let rel;
    try { rel = decodeURIComponent(pathname); } catch { return false; }
    if (rel.includes('\0')) return false;
    let file = path.join(root, path.normalize(rel));
    if (file !== root && !file.startsWith(root + path.sep)) return false;
    try {
      let stat = await fs.promises.stat(file);
      if (stat.isDirectory()) { file = path.join(file, 'index.html'); stat = await fs.promises.stat(file); }
      const ext = path.extname(file).toLowerCase();
      const body = await fs.promises.readFile(file);
      res.statusCode = 200;
      res.setHeader('Content-Type', TYPES[ext] || 'application/octet-stream');
      res.setHeader('Content-Length', body.length);
      res.setHeader('Cache-Control', ext === '.html' ? 'no-cache' : 'public, max-age=300');
      res.setHeader('Content-Security-Policy', CSP);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('X-Frame-Options', 'DENY');
      res.setHeader('Referrer-Policy', 'same-origin');
      res.end(req.method === 'HEAD' ? undefined : body);
      return true;
    } catch { return false; }
  };
}

module.exports = { createStatic };
