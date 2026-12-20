import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { dirname, extname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import authConfig from './api/auth/config.js';
import authGoogle from './api/auth/google.js';
import authLogout from './api/auth/logout.js';
import authMe from './api/auth/me.js';
import folders from './api/folders.js';
import palettes from './api/palettes.js';

dotenv.config();

const projectRoot = dirname(fileURLToPath(import.meta.url));
const maxRequestBodySize = 1024 * 1024;
const apiHandlers = new Map([
  ['/api/auth/config', authConfig],
  ['/api/auth/google', authGoogle],
  ['/api/auth/logout', authLogout],
  ['/api/auth/me', authMe],
  ['/api/folders', folders],
  ['/api/palettes', palettes]
]);
const mimeTypes = new Map([
  ['.css', 'text/css; charset=utf-8'],
  ['.html', 'text/html; charset=utf-8'],
  ['.ico', 'image/x-icon'],
  ['.jpeg', 'image/jpeg'],
  ['.jpg', 'image/jpeg'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.png', 'image/png'],
  ['.svg', 'image/svg+xml'],
  ['.webp', 'image/webp']
]);

class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function sendJson(response, status, data) {
  response.statusCode = status;
  response.setHeader('Content-Type', 'application/json; charset=utf-8');
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.end(JSON.stringify(data));
}

async function readJsonBody(request) {
  const chunks = [];
  let size = 0;

  for await (const chunk of request) {
    size += chunk.length;
    if (size > maxRequestBodySize) {
      throw new RequestError(413, 'Request body is too large.');
    }
    chunks.push(chunk);
  }

  if (size === 0) return {};
  if (!String(request.headers['content-type'] || '').toLowerCase().includes('application/json')) {
    throw new RequestError(415, 'Requests must use application/json.');
  }

  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new RequestError(400, 'Request body must be valid JSON.');
  }
}

async function handleApiRequest(request, response, url) {
  const handler = apiHandlers.get(url.pathname);
  if (!handler) {
    sendJson(response, 404, { error: 'API route not found.' });
    return;
  }

  let body = {};
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    try {
      body = await readJsonBody(request);
    } catch (error) {
      const status = error instanceof RequestError ? error.status : 400;
      const message = error instanceof Error ? error.message : 'Invalid request body.';
      sendJson(response, status, { error: message });
      return;
    }
  }

  const apiRequest = {
    method: request.method,
    query: Object.fromEntries(url.searchParams),
    body,
    headers: request.headers
  };
  const apiResponse = {
    status(code) {
      response.statusCode = code;
      return this;
    },
    setHeader(name, value) {
      response.setHeader(name, value);
      return this;
    },
    json(data) {
      if (!response.headersSent) {
        response.setHeader('Content-Type', 'application/json; charset=utf-8');
        response.setHeader('X-Content-Type-Options', 'nosniff');
      }
      response.end(JSON.stringify(data));
      return this;
    }
  };

  try {
    await handler(apiRequest, apiResponse);
    if (!response.writableEnded) {
      sendJson(response, 500, { error: 'API handler did not return a response.' });
    }
  } catch (error) {
    console.error(`Unhandled error in ${url.pathname}:`, error);
    if (!response.headersSent) {
      sendJson(response, 500, { error: 'The API request could not be completed.' });
    } else {
      response.end();
    }
  }
}

async function handleStaticRequest(request, response, url) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.setHeader('Allow', 'GET, HEAD');
    response.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end('Method not allowed.');
    return;
  }

  let decodedPath;
  try {
    decodedPath = decodeURIComponent(url.pathname);
  } catch {
    response.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end('Invalid URL path.');
    return;
  }

  const relativePath = decodedPath.replace(/^[/\\]+/, '') || 'index.html';
  const pathSegments = relativePath.split(/[\\/]/);
  if (pathSegments.some(segment =>
    segment.startsWith('.') ||
    ['api', 'lib', 'node_modules'].includes(segment.toLowerCase())
  )) {
    response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end('Not found.');
    return;
  }

  const filePath = resolve(projectRoot, relativePath);
  const pathFromRoot = relative(projectRoot, filePath);
  if (
    pathFromRoot === '..' ||
    pathFromRoot.startsWith(`..${sep}`) ||
    isAbsolute(pathFromRoot)
  ) {
    response.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end('Forbidden.');
    return;
  }

  const contentType = mimeTypes.get(extname(filePath).toLowerCase());
  if (!contentType) {
    response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end('Not found.');
    return;
  }

  try {
    const fileInfo = await stat(filePath);
    if (!fileInfo.isFile()) {
      response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      response.end('Not found.');
      return;
    }

    const content = await readFile(filePath);
    response.writeHead(200, {
      'Cache-Control': 'no-store',
      'Content-Length': content.length,
      'Content-Type': contentType,
      'X-Content-Type-Options': 'nosniff'
    });
    response.end(request.method === 'HEAD' ? undefined : content);
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT') {
      response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      response.end('Not found.');
      return;
    }
    throw error;
  }
}

const server = createServer(async (request, response) => {
  let url;
  try {
    url = new URL(request.url || '/', 'http://127.0.0.1');
  } catch {
    sendJson(response, 400, { error: 'Invalid request URL.' });
    return;
  }

  try {
    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
      await handleApiRequest(request, response, url);
    } else {
      await handleStaticRequest(request, response, url);
    }
  } catch (error) {
    console.error('Development server request failed:', error);
    if (!response.headersSent) {
      sendJson(response, 500, { error: 'The development server could not complete this request.' });
    } else {
      response.end();
    }
  }
});

const port = Number(process.env.PORT || 3000);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT must be a valid TCP port.');
}

server.listen(port, '127.0.0.1', () => {
  console.log(`ColorLife is available at http://localhost:${port}`);
});
