// node --test hall-presence/server.test.js  (Node 22: 브라우저와 같은 WebSocket 이 내장)
'use strict';
process.env.HALL_PORT = '39123';
const test = require('node:test');
const assert = require('node:assert');
const { server, cleanLook, cleanP } = require('./server.js');
const URL = 'ws://127.0.0.1:39123/hall-ws';
const open = (origin) => new Promise((ok, no) => {
  const ws = new WebSocket(URL, { headers: { origin } }); const got = [];
  ws.onmessage = (e) => got.push(JSON.parse(e.data)); ws.onopen = () => ok({ ws, got }); ws.onerror = () => no(new Error('closed'));
});
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

test('두 방문자가 서로의 생김새와 위치를 받음', async () => {
  const a = await open('https://doster-website.pages.dev');
  a.ws.send(JSON.stringify({ t: 'hi', look: { skin: 0xeec39a, shirt: 0x2d3a5a, hair: { style: 'bob', color: 0 } } }));
  await wait(80);
  const b = await open('https://dostervibes.kro.kr');
  b.ws.send(JSON.stringify({ t: 'hi', look: { skin: 0xc68a5e, evil: '<script>' } }));
  await wait(80);
  a.ws.send(JSON.stringify({ t: 'p', p: [1.234567, 1.6, -3, 0.5, 0.1] }));
  await wait(80);
  const init = b.got.find((m) => m.t === 'init');
  assert.equal(init.peers.length, 1);
  assert.deepEqual(init.peers[0].look.hair, { style: 'bob', color: 0 });
  const join = a.got.find((m) => m.t === 'join');
  assert.ok(join && !('evil' in join.look));
  const mv = b.got.find((m) => m.t === 'p');
  assert.deepEqual(mv.p, [1.23, 1.6, -3, 0.5, 0.1]);
  b.ws.close(); await wait(120);
  assert.ok(a.got.some((m) => m.t === 'bye' && m.id === join.id));
  a.ws.close();
});

test('모르는 사이트에서 온 연결은 거절', async () => {
  await assert.rejects(open('https://example.com'));
});

test('값 검사', () => {
  assert.equal(cleanLook({ shirt: 1 }), null);
  assert.equal(cleanP([1, 2, 'x', 4]), null);
  assert.equal(cleanP([1, 2, 3, 1e9]), null);
});

test.after(() => server.close());
