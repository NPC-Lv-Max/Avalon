'use strict';
const { createServer } = require('node:http');
const { createHash, randomBytes } = require('node:crypto');
const { join, extname } = require('node:path');
const { createReadStream, statSync, mkdirSync } = require('node:fs');
const { Rooms, Problem } = require('./rooms.cjs');
const { version } = require('../package.json');
const root = join(__dirname, '..', 'docs');
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};
function send(res, status, value) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(value));
}
function asset(req, res, path) {
  if (path === '/') path = '/index.html';
  if (path === '/round') {
    res.writeHead(308, { Location: '/round/' });
    return res.end();
  }
  if (path === '/round/') path = '/round/index.html';
  const type = mime[extname(path)];
  if (
    !type ||
    !(path === '/index.html' || /^\/(art|round|online)\/(?:[a-z\d_-]+\/)*[a-z\d_-]+\.[a-z\d]+$/i.test(path))
  )
    return send(res, 404, { error: 'ไม่พบไฟล์' });
  const file = join(root, path);
  const stat = statSync(file, { throwIfNoEntry: false });
  if (!stat?.isFile()) return send(res, 404, { error: 'ไม่พบไฟล์' });
  const tag = '"' + stat.size + '-' + Math.floor(stat.mtimeMs) + '"';
  res.setHeader('ETag', tag);
  res.setHeader('Cache-Control', /^image|^font/.test(type) ? 'public, max-age=3600' : 'no-cache');
  if (req.headers['if-none-match'] === tag) {
    res.writeHead(304);
    res.end();
    return;
  }
  res.writeHead(200, { 'Content-Type': type, 'Content-Length': stat.size });
  if (req.method === 'HEAD') return res.end();
  createReadStream(file)
    .on('error', () => res.destroy())
    .pipe(res);
}
async function payload(req) {
  if (req.headers['content-type']?.split(';')[0] !== 'application/json')
    throw new Problem('รูปแบบคำขอไม่ถูกต้อง', 415);
  const buffers = [];
  let bytes = 0;
  for await (const part of req) {
    bytes += part.length;
    if (bytes > 4096) throw new Problem('ข้อมูลยาวเกินไป', 413);
    buffers.push(part);
  }
  let value;
  try {
    value = JSON.parse(Buffer.concat(buffers).toString('utf8'));
  } catch {}
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Problem('ข้อมูลไม่ถูกต้อง');
  return value;
}

function application(rooms = new Rooms()) {
  const attempts = new Map();
  const timer = setInterval(() => {
    rooms.sweep();
    attempts.clear();
  }, 60000).unref();
  const server = createServer(async (req, res) => {
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    );
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    try {
      const path = req.url.split('?')[0];
      if (req.method === 'GET' || req.method === 'HEAD') return asset(req, res, path);
      if (req.method !== 'POST' || !/^\/api\/(profile|create|lookup|join|watch|sync|command|equip)$/.test(path))
        throw new Problem('ไม่พบคำสั่ง', 404);
      const origin = req.headers.origin;
      const allowed = [`http://${req.headers.host}`, `https://${req.headers.host}`];
      if (process.env.CODEX_PREVIEW_HOST) allowed.push('https://' + process.env.CODEX_PREVIEW_HOST);
      if (process.env.PUBLIC_ORIGIN) allowed.push(process.env.PUBLIC_ORIGIN);
      if ((origin && !allowed.includes(origin)) || req.headers['sec-fetch-site'] === 'cross-site')
        throw new Problem('ส่งคำสั่งจากหน้าเกมเท่านั้น', 403);
      const route = path.slice(5);
      const body = await payload(req);
      let key = req.headers.cookie?.match(/(?:^|;\s*)avalon_guest=([\w-]{43})(?:;|$)/)?.[1];
      if (!key && route === 'profile') {
        key = randomBytes(32).toString('base64url');
        const secure = origin?.startsWith('https:') || process.env.COOKIE_SECURE === '1';
        res.setHeader(
          'Set-Cookie',
          `avalon_guest=${key}; HttpOnly; SameSite=Lax; Path=/; Max-Age=31536000` +
            (secure ? '; Secure' : ''),
        );
      }
      if (!key && route !== 'watch') throw new Problem('กรุณาเปิดคุกกี้แล้วโหลดหน้าใหม่', 403);
      const id = key ? createHash('sha256').update(key).digest('hex') : null;
      const ip = req.socket.remoteAddress;
      const slow =
        route === 'create' || route === 'lookup' || route === 'join' || (route === 'watch' && !rooms.rooms.has(body.code));
      const bucket = (slow ? 'join:' : 'api:') + ip;
      const count = (attempts.get(bucket) || 0) + 1;
      attempts.set(bucket, count);
      if (count > (slow ? 120 : 12000)) throw new Problem('มีคำขอจำนวนมาก กรุณารอสักครู่', 429);
      const result = rooms.handle(route, id, body, req.headers['x-seat']);
      send(res, 200, { ...result, version });
    } catch (err) {
      if (err instanceof Problem) return send(res, err.status, { error: err.message });
      // Avoid writing credentials, command bodies or private snapshots to logs.
      console.error('Room request failed', err.name);
      send(res, 500, { error: 'เซิร์ฟเวอร์ขัดข้อง กรุณาลองอีกครั้ง' });
    }
  });
  server.on('close', () => {
    clearInterval(timer);
    rooms.close();
  });
  return server;
}
if (require.main === module) {
  const dir = process.env.AVALON_DATA_DIR || join(__dirname, '..', '.data');
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const port = Number(process.env.PORT || 3000);
  application(new Rooms(join(dir, 'profiles.sqlite'))).listen(port, process.env.HOST || '127.0.0.1', () =>
    console.log('Avalon v' + version + ' listening on ' + port),
  );
}
module.exports = { application };
