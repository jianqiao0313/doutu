import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { startDoutuServer } from '../server.mjs';

async function fixture(options = {}) {
  const root = await mkdtemp(join(tmpdir(), 'doutu-server-'));
  const web = join(root, 'web');
  const data = join(root, 'data');
  await mkdir(join(web, 'assets'), { recursive: true });
  await writeFile(join(web, 'index.html'), '<!doctype html><title>doutu</title>');
  await writeFile(join(web, 'templates.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  await writeFile(join(web, 'assets', 'ok.webp'), 'RIFF');
  const catalogPath = join(root, 'catalog.json');
  await writeFile(catalogPath, JSON.stringify(Array.from({ length: 480 }, (_, id) => ({ id }))));
  const server = await startDoutuServer({
    port: 0, host: '127.0.0.1', webDir: web, dataDir: data, catalogPath, ...options,
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  return { root, web, data, catalogPath, server, base };
}

test('counts API accepts only its own origin and explicitly allowed public origins', async () => {
  const app = await fixture({ allowedOrigins: 'https://one.example:4433,https://two.example' });
  try {
    const post = origin => fetch(`${app.base}/api/counts`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin },
      body: '{"id":7}',
    });

    assert.equal((await post('https://one.example:4433')).status, 200);
    assert.equal((await post('https://two.example')).status, 200);
    assert.equal((await post(app.base)).status, 200);

    for (const origin of [
      'https://evil.example',
      'https://one.example',
      'http://one.example:4433',
      'null',
    ]) {
      assert.equal((await post(origin)).status, 403, origin);
    }
    assert.deepEqual(await (await fetch(`${app.base}/api/counts`)).json(), { 7: 3 });
  } finally {
    await close(app);
  }
});

async function close(value) {
  if (!value) return;
  await new Promise(resolve => value.server.close(resolve));
  await rm(value.root, { recursive: true, force: true });
}

async function builtFixture() {
  const root = await mkdtemp(join(tmpdir(), 'doutu-built-server-'));
  const server = await startDoutuServer({ port: 0, host: '127.0.0.1', dataDir: join(root, 'data') });
  return { root, server, base: `http://127.0.0.1:${server.address().port}` };
}

function renderedCards(html) {
  const grid = html.match(/<div id="grid">([\s\S]*?)<\/div>/)?.[1];
  assert(grid, 'server-rendered grid is missing');
  return [...grid.matchAll(/<button class="card" data-id="(\d+)"[\s\S]*?<\/button>/g)]
    .map(match => ({ id: Number(match[1]), html: match[0] }));
}

test('counts API validates input, rejects cross-origin/custom counts, and persists concurrent updates', async () => {
  let app = await fixture();
  const { root, web, data, catalogPath } = app;
  try {
    let response = await fetch(`${app.base}/api/counts`);
    assert.deepEqual(await response.json(), {});
    assert.equal(response.headers.get('cache-control'), 'no-store');

    const post = (value, headers = {}) => fetch(`${app.base}/api/counts`, {
      method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(value),
    });
    for (const value of [{ id: -1 }, { id: 500 }, { id: 1.5 }, { id: '1' }, { id: 1, count: 99 }]) {
      assert.equal((await post(value)).status, 400);
    }
    assert.equal((await fetch(`${app.base}/api/counts`, { method: 'POST', body: '{}' })).status, 415);
    assert.equal((await post({ id: 1 }, { origin: 'https://evil.example' })).status, 403);
    assert.equal((await fetch(`${app.base}/api/counts`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: `{"id":1,"padding":"${'x'.repeat(1100)}"}`,
    })).status, 413);

    const results = await Promise.all(Array.from({ length: 40 }, () => post({ id: 499 }).then(r => r.json())));
    assert.deepEqual(results.map(result => result.count).sort((a, b) => a - b), Array.from({ length: 40 }, (_, i) => i + 1));
    response = await fetch(`${app.base}/api/counts`);
    assert.deepEqual(await response.json(), { 499: 40 });
    assert.deepEqual(JSON.parse(await readFile(join(data, 'counts.json'), 'utf8')), { 499: 40 });

    await new Promise(resolve => app.server.close(resolve));
    app.server = await startDoutuServer({ port: 0, host: '127.0.0.1', webDir: web, dataDir: data, catalogPath });
    app.base = `http://127.0.0.1:${app.server.address().port}`;
    assert.deepEqual(await (await fetch(`${app.base}/api/counts`)).json(), { 499: 40 });
  } finally {
    await close({ ...app, root });
  }
});

test('static server exposes only the built site with nginx-equivalent headers and methods', async () => {
  const app = await fixture();
  try {
    let response = await fetch(`${app.base}/`);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), /^text\/html/);
    assert.equal(response.headers.get('cache-control'), 'no-cache');
    assert(Date.parse(response.headers.get('expires')) <= Date.now());
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(response.headers.get('referrer-policy'), 'no-referrer');
    assert.match(response.headers.get('content-security-policy'), /frame-ancestors 'none'/);

    response = await fetch(`${app.base}/assets/ok.webp`, { method: 'HEAD' });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('content-type'), 'image/webp');
    assert.equal(response.headers.get('cache-control'), 'public, max-age=86400');
    assert(Date.parse(response.headers.get('expires')) > Date.now());
    assert.equal(await response.text(), '');

    assert.equal((await fetch(`${app.base}/index.html`)).status, 200);
    for (const path of ['/server.mjs', '/catalog.json', '/assets/%2e%2e%2findex.html', '/assets/%2e%2e%2fserver.mjs', '/assets/.hidden']) {
      assert.equal((await fetch(app.base + path)).status, 404, path);
    }
    response = await fetch(`${app.base}/`, { method: 'POST' });
    assert.equal(response.status, 405);
    assert.equal(response.headers.get('allow'), 'GET, HEAD');
    assert.equal((await fetch(`${app.base}/api/counts`, { method: 'HEAD' })).status, 405);
  } finally {
    await close(app);
  }
});

test('built site server-renders the ranked first page with live counts', async () => {
  const app = await builtFixture();
  try {
    for (const pathname of ['/', '/index.html']) {
      const response = await fetch(app.base + pathname);
      const html = await response.text();
      const cards = renderedCards(html);
      assert.equal(response.status, 200);
      assert.equal(response.headers.get('cache-control'), 'no-store');
      assert.equal(cards.length, 18);
      assert.equal(cards[0].id, 0);
      assert.ok(cards.some(card => /<img\b[^>]*src="(?:\/)?assets\/[^"]+"/.test(card.html)));
    }

    let response = await fetch(`${app.base}/api/counts`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"id":499}',
    });
    assert.equal(response.status, 200);
    response = await fetch(`${app.base}/`);
    let html = await response.text();
    let cards = renderedCards(html);
    assert.equal(cards[0].id, 499);
    assert.match(cards[0].html, /生成 1 次/);

    response = await fetch(`${app.base}/api/counts`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"id":0}',
    });
    assert.equal(response.status, 200);
    response = await fetch(`${app.base}/`);
    html = await response.text();
    cards = renderedCards(html);
    assert.deepEqual(cards.slice(0, 2).map(card => card.id), [0, 499]);

    const head = await fetch(`${app.base}/`, { method: 'HEAD' });
    assert.equal(head.status, 200);
    assert.equal(head.headers.get('content-length'), String(Buffer.byteLength(html)));
    assert.equal(await head.text(), '');
  } finally {
    await close(app);
  }
});

test('count storage failure does not affect the static site', async () => {
  const app = await fixture();
  try {
    await rm(app.data, { recursive: true, force: true });
    await writeFile(app.data, 'not a directory');
    const response = await fetch(`${app.base}/api/counts`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"id":0}',
    });
    assert.equal(response.status, 503);
    assert.equal((await fetch(`${app.base}/`)).status, 200);
  } finally {
    await close(app);
  }
});

test('an unreadable or corrupt counts file is never replaced with empty data', async () => {
  const app = await fixture();
  const original = '{"499":7';
  try {
    await new Promise(resolve => app.server.close(resolve));
    await mkdir(app.data, { recursive: true });
    await writeFile(join(app.data, 'counts.json'), original);
    app.server = await startDoutuServer({
      port: 0, host: '127.0.0.1', webDir: app.web, dataDir: app.data, catalogPath: app.catalogPath,
    });
    app.base = `http://127.0.0.1:${app.server.address().port}`;
    const response = await fetch(`${app.base}/api/counts`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"id":499}',
    });
    assert.equal(response.status, 503);
    assert.equal(await readFile(join(app.data, 'counts.json'), 'utf8'), original);
    assert.equal((await fetch(`${app.base}/`)).status, 200);
  } finally {
    await close(app);
  }
});
