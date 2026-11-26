import { createServer } from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const publicDirectory = fileURLToPath(new URL('./app/', import.meta.url));
const rootDirectory = resolve(publicDirectory);
const contentTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
};

createServer((request, response) => {
  try {
    const requestedPath = decodeURIComponent(new URL(request.url || '/', 'http://localhost').pathname);
    const relativePath = requestedPath.endsWith('/') ? requestedPath + 'index.html' : requestedPath;
    const requestedFile = resolve(rootDirectory, '.' + relativePath);
    if (!requestedFile.startsWith(rootDirectory + sep)) {
      response.writeHead(403).end('This path is not available.');
      return;
    }
    const information = statSync(requestedFile);
    if (!information.isFile()) throw new Error('Not a regular file');
    response.writeHead(200, {
      'Content-Type': contentTypes[extname(requestedFile)] || 'application/octet-stream',
      'Content-Length': information.size,
      'Cache-Control': 'no-store',
    });
    createReadStream(requestedFile).pipe(response);
  } catch {
    response.writeHead(404).end('This file could not be found.');
  }
}).listen(8080, '::1', () => console.log('Statistik Indonesia is ready at http://localhost:8080'));
