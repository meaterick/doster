// 3D 전시장(gallery.html) 방문자 위치 중계 서버 — 의존성 없는 작은 WebSocket 서버.
// 각 방문자는 자기 위치만 보내고, 서버는 그대로 다른 방문자에게 전달한다 (저장하는 것 없음, 메모리에만).
// Caddy 가 https://dostervibes.kro.kr/hall-ws 를 여기(127.0.0.1:3001)로 넘긴다. PM2 앱 이름: hall-presence
'use strict';
const http = require('http');
const crypto = require('crypto');

const PORT = Number(process.env.HALL_PORT || 3001);
const HOST = process.env.HALL_HOST || '127.0.0.1';
const PATH = '/hall-ws';
const MAX_CLIENTS = 80;                 // 동시에 최대
const MAX_PER_IP = 6;                   // 한 사람(IP)이 여러 탭을 열어도 이만큼만
const MAX_FRAME = 4096;                 // 메시지 하나 최대 크기 (생김새 + 위치면 충분)
const ORIGINS = [
  /^https:\/\/(www\.)?dohyeonsong\.com$/,                     // 정식 주소 (2026-12-08~)
  /^https:\/\/dostervibes\.kro\.kr$/,
  /^https:\/\/([a-z0-9-]+\.)?doster-website\.pages\.dev$/,   // 도현의 Cloudflare Pages (미리보기 주소 포함)
  /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/,
];
const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

const clients = new Map();              // id -> client
let seq = 0;

/* ---------- 받은 값 검사: 아는 값만, 범위 안에서 ---------- */
const COL = (v) => Number.isInteger(v) && v >= 0 && v <= 0xffffff;
function cleanLook(o) {
  if (!o || typeof o !== 'object') return null;
  const out = {};
  for (const k of ['skin', 'shirt', 'pants', 'shoes', 'scarf', 'hood', 'glasses']) if (COL(o[k])) out[k] = o[k];
  if (!('skin' in out)) return null;
  if (['oval', 'dot', 'bar'].includes(o.eyes)) out.eyes = o.eyes;
  if (['smile', 'grin'].includes(o.mouth)) out.mouth = o.mouth;
  if (o.blush === true) out.blush = true;
  if (o.hair && ['short', 'bob'].includes(o.hair.style) && COL(o.hair.color)) out.hair = { style: o.hair.style, color: o.hair.color };
  if (o.hat && ['beanie', 'cap'].includes(o.hat.style) && COL(o.hat.color)) out.hat = { style: o.hat.style, color: o.hat.color };
  return out;
}
function cleanP(p) {
  if (!Array.isArray(p) || p.length < 4 || p.length > 5) return null;
  for (const v of p) if (typeof v !== 'number' || !Number.isFinite(v) || Math.abs(v) > 500) return null;
  return p.map((v, i) => (i < 3 ? Math.round(v * 100) / 100 : Math.round(v * 1000) / 1000));
}

/* ---------- WebSocket 프레임 (RFC 6455, 필요한 만큼만) ---------- */
function frame(op, payload) {
  const len = payload.length;
  const head = len < 126 ? Buffer.from([0x80 | op, len]) : len < 65536 ? Buffer.from([0x80 | op, 126, len >> 8, len & 255]) : null;
  if (!head) throw new Error('too big');
  return Buffer.concat([head, payload]);
}
function send(c, obj) { if (c.open) { try { c.socket.write(frame(1, Buffer.from(typeof obj === 'string' ? obj : JSON.stringify(obj)))); } catch (e) { drop(c); } } }
function broadcast(from, obj) { const s = JSON.stringify(obj); for (const c of clients.values()) if (c !== from && c.hi) send(c, s); }
function drop(c, code) {
  if (!c.open) return;
  c.open = false;
  try { if (code) c.socket.end(frame(8, Buffer.from([code >> 8, code & 255]))); else c.socket.destroy(); } catch (e) { /* 이미 끊김 */ }
  setTimeout(() => c.socket.destroy(), 1000).unref();
  clients.delete(c.id);
  if (c.hi) broadcast(c, { t: 'bye', id: c.id });
}

function onMessage(c, text) {
  // 초당 20개까지 (넘치면 버림, 크게 넘치면 끊음)
  const now = Date.now();
  c.tokens = Math.min(20, c.tokens + ((now - c.last) / 1000) * 20); c.last = now;
  if (c.tokens < 1) { if (++c.over > 200) drop(c, 1008); return; }
  c.tokens -= 1;
  let m; try { m = JSON.parse(text); } catch (e) { return; }
  if (!m || typeof m !== 'object') return;
  if (m.t === 'hi' && !c.hi) {
    const look = cleanLook(m.look); if (!look) return drop(c, 1008);
    c.hi = true; c.look = look;
    send(c, { t: 'init', id: c.id, peers: [...clients.values()].filter((o) => o !== c && o.hi).map((o) => ({ id: o.id, look: o.look, p: o.p })) });
    broadcast(c, { t: 'join', id: c.id, look });
  } else if (m.t === 'p' && c.hi) {
    const p = cleanP(m.p); if (!p) return;
    c.p = p;
    broadcast(c, { t: 'p', id: c.id, p });
  }
}

function onData(c, chunk) {
  c.buf = c.buf.length ? Buffer.concat([c.buf, chunk]) : chunk;
  c.seen = Date.now();
  while (c.open && c.buf.length >= 2) {
    const b0 = c.buf[0], b1 = c.buf[1], fin = b0 & 0x80, op = b0 & 0x0f, masked = b1 & 0x80;
    let len = b1 & 0x7f, off = 2;
    if (!masked || !fin || (b0 & 0x70)) return drop(c, 1002);     // 브라우저는 항상 가리고(mask), 한 번에 보냄
    if (len === 126) { if (c.buf.length < 4) return; len = c.buf.readUInt16BE(2); off = 4; }
    else if (len === 127) return drop(c, 1009);
    if (len > MAX_FRAME) return drop(c, 1009);
    if (c.buf.length < off + 4 + len) return;
    const mask = c.buf.subarray(off, off + 4), data = Buffer.from(c.buf.subarray(off + 4, off + 4 + len));
    for (let i = 0; i < len; i++) data[i] ^= mask[i & 3];
    c.buf = c.buf.subarray(off + 4 + len);
    if (op === 1) onMessage(c, data.toString('utf8'));
    else if (op === 8) return drop(c, 1000);
    else if (op === 9) { try { c.socket.write(frame(10, data)); } catch (e) { drop(c); } }
    else if (op === 10) { /* pong */ }
    else return drop(c, 1003);
  }
}

const server = http.createServer((req, res) => {
  if (req.url === '/health') { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ ok: true, visitors: clients.size })); return; }
  res.writeHead(404); res.end();
});

server.on('upgrade', (req, socket) => {
  const reject = (code, msg) => { socket.end(`HTTP/1.1 ${code} ${msg}\r\nConnection: close\r\n\r\n`); };
  const url = (req.url || '').split('?')[0];
  if (url !== PATH) return reject(404, 'Not Found');
  const origin = req.headers.origin || '';
  if (!ORIGINS.some((re) => re.test(origin))) return reject(403, 'Forbidden');
  const key = req.headers['sec-websocket-key'];
  if (!key || req.headers['sec-websocket-version'] !== '13' || !/websocket/i.test(req.headers.upgrade || '')) return reject(400, 'Bad Request');
  const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  if (clients.size >= MAX_CLIENTS) return reject(503, 'Busy');
  let same = 0; for (const c of clients.values()) if (c.ip === ip) same++;
  if (same >= MAX_PER_IP) return reject(429, 'Too Many');
  const accept = crypto.createHash('sha1').update(key + GUID).digest('base64');
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
  socket.setNoDelay(true);
  const c = { id: (++seq).toString(36) + crypto.randomBytes(3).toString('hex'), socket, ip, buf: Buffer.alloc(0), open: true, hi: false, look: null, p: null, tokens: 20, last: Date.now(), over: 0, seen: Date.now() };
  clients.set(c.id, c);
  socket.on('data', (d) => onData(c, d));
  socket.on('close', () => drop(c));
  socket.on('error', () => drop(c));
});

// 30초마다 ping. 75초 동안 아무 소식이 없으면 끊긴 것으로 봄 (폰이 잠들거나 와이파이가 바뀐 경우)
setInterval(() => {
  const now = Date.now();
  for (const c of clients.values()) {
    if (now - c.seen > 75000) drop(c);
    else try { c.socket.write(frame(9, Buffer.alloc(0))); } catch (e) { drop(c); }
  }
}, 30000).unref();

server.listen(PORT, HOST, () => console.log(`hall-presence: ${HOST}:${PORT}${PATH}`));
process.on('SIGINT', () => process.exit(0));
process.on('SIGTERM', () => process.exit(0));
module.exports = { server, cleanLook, cleanP };
