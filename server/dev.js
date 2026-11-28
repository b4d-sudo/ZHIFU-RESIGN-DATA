import { createServer as createHttpServer } from 'node:http';
import { createServer as createViteServer } from 'vite';
import dotenv from 'dotenv';
import loginHandler from '../api/login.js';
import logoutHandler from '../api/logout.js';
import recordsHandler from '../api/records.js';
import sessionHandler from '../api/session.js';

dotenv.config({ path: '.env.local' });

const apiHandlers = new Map([
  ['/api/login', loginHandler],
  ['/api/logout', logoutHandler],
  ['/api/session', sessionHandler],
  ['/api/records', recordsHandler]
]);

async function dispatchApi(req, res, handler) {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  req.query = Object.fromEntries(url.searchParams.entries());
  res.status = (statusCode) => {
    res.statusCode = statusCode;
    return res;
  };
  res.json = (payload) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify(payload));
    return res;
  };

  if (
    req.method === 'POST' &&
    (Number(req.headers['content-length']) > 0 || req.headers['transfer-encoding'])
  ) {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > 4 * 1024 * 1024) {
        return res.status(413).json({ error: 'Request body is too large.' });
      }
      chunks.push(chunk);
    }
    try {
      req.body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    } catch {
      return res.status(400).json({ error: 'Invalid request body.' });
    }
  }

  await handler(req, res);
}

const vite = await createViteServer({
  appType: 'spa',
  server: { middlewareMode: true }
});

const server = createHttpServer((req, res) => {
  const pathname = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`).pathname;
  if (pathname.startsWith('/api/')) {
    const handler = apiHandlers.get(pathname);
    if (!handler) {
      res.statusCode = 404;
      res.end('Not found');
      return;
    }
    dispatchApi(req, res, handler).catch((error) => {
      console.error('Local API request failed:', error);
      if (!res.headersSent) res.statusCode = 500;
      if (!res.writableEnded) res.end('Internal server error');
    });
    return;
  }
  vite.middlewares(req, res);
});

const port = Number(process.env.PORT) || 5173;
server.listen(port, '127.0.0.1', () => {
  console.log(`Local app available at http://127.0.0.1:${port}/`);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    server.close();
    vite.close();
  });
}
