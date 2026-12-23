import { createReadStream } from 'node:fs';
import { mkdir, open, readFile, realpath, rename, rm, stat } from 'node:fs/promises';
import { createServer as createHttpServer } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import './src/motion.js';
import { createLibrary } from './src/gallery.mjs';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "default-src 'none'; img-src 'self' blob: data:; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
};
const TYPES = new Map([
  ['.css', 'text/css; charset=utf-8'], ['.gif', 'image/gif'],
  ['.html', 'text/html; charset=utf-8'], ['.ico', 'image/x-icon'],
  ['.jpeg', 'image/jpeg'], ['.jpg', 'image/jpeg'], ['.js', 'text/javascript; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'], ['.png', 'image/png'],
  ['.svg', 'image/svg+xml'], ['.webp', 'image/webp'],
]);

function reply(response, status, body = '', headers = {}) {
  response.writeHead(status, { ...SECURITY_HEADERS, ...headers });
  response.end(body);
}

function json(response, status, value) {
  reply(response, status, JSON.stringify(value), {
    'Cache-Control': 'no-store',
    'Content-Type': 'application/json; charset=utf-8',
  });
}

async function body(request, limit = 1024) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > limit) {
      request.resume();
      const error = new Error('request body too large');
      error.status = 413;
      throw error;
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

function allowedOrigin(request, publicOrigins) {
  const origin = request.headers.origin;
  if (!origin) return true;
  try {
    const parsed = new URL(origin);
    // A reverse proxy may replace Host. Only accept additional origins configured by the operator.
    return (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      parsed.origin === origin && (parsed.host === request.headers.host || publicOrigins.has(origin));
  } catch {
    return false;
  }
}

async function readCounts(file, validIds) {
  try {
    const value = JSON.parse(await readFile(file, 'utf8'));
    if (!value || Array.isArray(value) || typeof value !== 'object') throw new Error('invalid counts file');
    const entries = Object.entries(value);
    if (!entries.every(([id, count]) => /^(0|[1-9]\d*)$/.test(id) &&
        validIds.has(Number(id)) && Number.isSafeInteger(count) && count > 0)) {
      throw new Error('invalid counts file');
    }
    return { counts: Object.fromEntries(entries), writable: true };
  } catch (error) {
    if (error.code === 'ENOENT') return { counts: {}, writable: true };
    return { counts: {}, writable: false };
  }
}

async function atomicWrite(file, value, sequence) {
  const directory = resolve(file, '..');
  await mkdir(directory, { recursive: true });
  const temporary = `${file}.${process.pid}.${sequence}.tmp`;
  let handle;
  try {
    handle = await open(temporary, 'wx', 0o600);
    await handle.writeFile(JSON.stringify(value));
    await handle.sync();
    await handle.close();
    handle = undefined;
    await rename(temporary, file);
    let directoryHandle;
    try {
      directoryHandle = await open(directory, 'r');
      await directoryHandle.sync();
    } catch {} finally {
      await directoryHandle?.close().catch(() => {});
    }
  } catch (error) {
    await handle?.close().catch(() => {});
    await rm(temporary, { force: true }).catch(() => {});
    throw error;
  }
}

export async function createDoutuServer(options = {}) {
  const publicOrigins = new Set((options.allowedOrigins ?? process.env.DOUTU_ALLOWED_ORIGINS ?? '')
    .split(',').map(value => value.trim()).filter(Boolean));
  const webDir = resolve(options.webDir ?? process.env.WEB_DIR ?? join(HERE, 'web'));
  const dataDir = resolve(options.dataDir ?? process.env.DATA_DIR ?? '/data');
  const catalogPath = resolve(options.catalogPath ?? process.env.CATALOG_PATH ?? join(HERE, 'src/catalog.json'));
  const catalog = JSON.parse(await readFile(catalogPath, 'utf8'));
  if (!Array.isArray(catalog)) throw new Error('catalog must be an array');
  const {templates, order, pageSize, cardHTML} = createLibrary(catalog.map(item => ({
    ...item, src: 'assets/' + item.file, animated: item.file?.endsWith('.gif'),
  })), globalThis.motionTemplates);
  const validIds = new Set(order);
  const countsFile = join(dataDir, 'counts.json');
  const stored = await readCounts(countsFile, validIds);
  let counts = stored.counts;
  const storageWritable = stored.writable;
  let sequence = 0;
  let writes = Promise.resolve();
  let indexTemplate;
  let renderedIndex;

  function renderIndex(html) {
    const first = order.slice().sort((a,b) => (counts[b] ?? 0) - (counts[a] ?? 0)).slice(0,pageSize);
    const cards = first.map(id => cardHTML(templates[id], counts[id] ?? 0, id === 0)).join('');
    return Buffer.from(html.replace('/*COUNTS*/null', () => JSON.stringify(counts))
      .replace('<!--FIRST_PAGE-->', () => cards));
  }

  async function serveStatic(request, response, pathname) {
    let relative;
    let cache;
    if (pathname === '/' || pathname === '/index.html') {
      relative = 'index.html';
      cache = 'no-cache';
    } else if (pathname === '/templates.png') {
      relative = 'templates.png';
      cache = 'public, max-age=86400';
    } else if (/^\/assets\/[A-Za-z0-9][A-Za-z0-9._-]*$/.test(pathname)) {
      relative = pathname.slice(1);
      cache = 'public, max-age=86400';
    } else {
      return reply(response, 404);
    }
    try {
      const root = await realpath(webDir);
      const file = await realpath(join(webDir, relative));
      if (!file.startsWith(root + sep)) return reply(response, 404);
      const info = await stat(file);
      if (!info.isFile()) return reply(response, 404);
      if (relative === 'index.html') {
        indexTemplate ??= await readFile(file, 'utf8');
        if (indexTemplate.includes('<!--FIRST_PAGE-->')) {
          renderedIndex ??= renderIndex(indexTemplate);
          return reply(response, 200, request.method === 'HEAD' ? '' : renderedIndex, {
            'Content-Type': TYPES.get('.html'),
            'Content-Length': renderedIndex.length,
            'Cache-Control': 'no-store',
          });
        }
      }
      const headers = {
        'Cache-Control': cache,
        'Content-Length': String(info.size),
        'Content-Type': TYPES.get(extname(file).toLowerCase()) ?? 'application/octet-stream',
        Expires: new Date(Date.now() + (cache === 'no-cache' ? -1000 : 86400000)).toUTCString(),
      };
      response.writeHead(200, { ...SECURITY_HEADERS, ...headers });
      if (request.method === 'HEAD') return response.end();
      createReadStream(file).on('error', () => response.destroy()).pipe(response);
    } catch {
      reply(response, 404);
    }
  }

  return createHttpServer(async (request, response) => {
    let pathname;
    try {
      pathname = decodeURIComponent(new URL(request.url, 'http://local').pathname);
    } catch {
      return reply(response, 400);
    }

    if (pathname === '/api/counts') {
      if (request.method === 'GET') return storageWritable ? json(response, 200, counts) :
        json(response, 503, { error: 'count storage unavailable' });
      if (request.method !== 'POST') return reply(response, 405, '', { Allow: 'GET, POST' });
      if (!allowedOrigin(request, publicOrigins)) return json(response, 403, { error: 'cross-origin writes are forbidden' });
      if ((request.headers['content-type'] ?? '').split(';', 1)[0].trim().toLowerCase() !== 'application/json') {
        return json(response, 415, { error: 'application/json required' });
      }
      let input;
      try {
        input = JSON.parse(await body(request));
      } catch (error) {
        return json(response, error.status ?? 400, { error: error.status ? error.message : 'invalid JSON' });
      }
      if (!input || Array.isArray(input) || Object.keys(input).length !== 1 ||
          !Object.hasOwn(input, 'id') || !Number.isInteger(input.id) || !validIds.has(input.id)) {
        return json(response, 400, { error: 'invalid template id' });
      }
      if (!storageWritable) return json(response, 503, { error: 'count storage unavailable' });
      const operation = writes.then(async () => {
        const next = { ...counts, [input.id]: (counts[input.id] ?? 0) + 1 };
        await atomicWrite(countsFile, next, ++sequence);
        counts = next;
        renderedIndex = undefined;
        return counts[input.id];
      });
      writes = operation.catch(() => {});
      try {
        return json(response, 200, { id: input.id, count: await operation });
      } catch {
        return json(response, 503, { error: 'count storage unavailable' });
      }
    }

    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return reply(response, 405, '', { Allow: 'GET, HEAD' });
    }
    return serveStatic(request, response, pathname);
  });
}

export async function startDoutuServer(options = {}) {
  const server = await createDoutuServer(options);
  const port = options.port ?? Number(process.env.PORT ?? 8080);
  await new Promise((resolveListen, reject) => {
    server.once('error', reject);
    server.listen(port, options.host ?? '0.0.0.0', resolveListen);
  });
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const server = await startDoutuServer();
  console.log(`doutu listening on ${server.address().port}`);
}
