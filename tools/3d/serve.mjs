// A static server for the site root, for looking at the site and for the
// scripts here that photograph it (posters.mjs). Local only.
//
//   node serve.mjs [port]        http://127.0.0.1:8090
//
// The scripts start their own copy on a free port: import {serve}.
import {createServer} from 'node:http';
import {createReadStream, statSync} from 'node:fs';
import {extname, join, normalize, sep} from 'node:path';
import {fileURLToPath} from 'node:url';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const TYPE = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.avif': 'image/avif', '.ico': 'image/x-icon', '.glb': 'model/gltf-binary', '.bin': 'application/octet-stream',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.mp4': 'video/mp4', '.txt': 'text/plain', '.xml': 'text/xml'
};
const site = () => createServer((req, res) => {
  let path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (path.endsWith(sep)) path += 'index.html';
  const file = join(ROOT, path);
  let st;
  try { st = statSync(file); if (!file.startsWith(ROOT) || !st.isFile()) throw 0; }
  catch { res.writeHead(404, {'content-type': 'text/plain'}); res.end('Not found'); return; }
  const head = {'content-type': TYPE[extname(file).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store', 'accept-ranges': 'bytes'};
  const r = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  if (r) {
    const a = r[1] ? +r[1] : Math.max(0, st.size - +r[2]), b = r[1] && r[2] ? Math.min(+r[2], st.size - 1) : st.size - 1;
    res.writeHead(206, {...head, 'content-range': `bytes ${a}-${b}/${st.size}`, 'content-length': b - a + 1});
    createReadStream(file, {start: a, end: b}).pipe(res);
  } else { res.writeHead(200, {...head, 'content-length': st.size}); createReadStream(file).pipe(res); }
});
// Resolves to {url, close}. Port 0: any free one.
export const serve = (port = 0) => new Promise((ok, no) => {
  const s = site(); s.on('error', no);
  s.listen(port, '127.0.0.1', () => ok({url: 'http://127.0.0.1:' + s.address().port, close: () => { s.close(); s.closeAllConnections(); }, unref: () => s.unref()}));
});
if (process.argv[1] === fileURLToPath(import.meta.url)) console.log((await serve(+process.argv[2] || 8090)).url);
