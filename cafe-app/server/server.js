'use strict';
// Servidor local: entrega la app, expone la API y guarda todo en SQLite.
// Solo escucha en este computador (127.0.0.1); nadie en la red puede entrar.
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { BaseDatos } = require('./db');

const [mayor, menor] = process.versions.node.split('.').map(Number);
if (mayor < 22 || (mayor === 22 && menor < 13)) {
  console.error(`\nSe necesita Node.js 22.13 o superior (tienes ${process.versions.node}).\nDescarga la versión LTS en https://nodejs.org\n`);
  process.exit(1);
}

const docs = path.join(os.homedir(), 'Documents');
const CARPETA = process.env.CAFE_DATOS || path.join(fs.existsSync(docs) ? docs : os.homedir(), 'CafeGestion');
const PUBLICO = path.join(__dirname, '..', 'public');
const PUERTO = Number(process.env.CAFE_PUERTO) || 4170;
const bd = new BaseDatos(CARPETA);

const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };

function responder(res, status, cuerpo, tipo = 'application/json; charset=utf-8', extra = {}) {
  res.writeHead(status, { 'Content-Type': tipo, 'Cache-Control': 'no-store', ...extra });
  res.end(typeof cuerpo === 'string' || Buffer.isBuffer(cuerpo) ? cuerpo : JSON.stringify(cuerpo));
}
function leerCuerpo(req, limite = 100 * 1024 * 1024) {
  return new Promise((ok, mal) => {
    const partes = []; let n = 0;
    req.on('data', c => { n += c.length; if (n > limite) { mal(Object.assign(new Error('Archivo demasiado grande'), { status: 413 })); req.destroy(); } else partes.push(c); });
    req.on('end', () => { try { ok(partes.length ? JSON.parse(Buffer.concat(partes).toString('utf8')) : {}); } catch { mal(Object.assign(new Error('JSON inválido'), { status: 400 })); } });
    req.on('error', mal);
  });
}

const rutas = {
  'GET /api/datos': () => bd.todo(),
  'GET /api/estado': () => ({ carpeta: CARPETA, archivo: bd.archivo, respaldos: bd.respaldos().slice(0, 10), vacia: bd.vacia(), node: process.versions.node }),
  'POST /api/cambios': async req => bd.aplicar(await leerCuerpo(req)),
  'POST /api/importar': async req => {
    const d = await leerCuerpo(req);
    if (!d || !d.config || !Array.isArray(d.pedidos)) throw Object.assign(new Error('No es un respaldo válido de la app'), { status: 400 });
    bd.reemplazar(d, d._motivo || 'importar');
    return { ok: true };
  },
  'POST /api/respaldo': () => ({ ok: true, archivo: path.basename(bd.respaldar('manual')) }),
  'GET /api/cambios': () => bd.cambios(300),
  'GET /api/respaldo.db': (req, res) => {
    const archivo = bd.respaldar('descarga');
    responder(res, 200, fs.readFileSync(archivo), 'application/octet-stream', { 'Content-Disposition': `attachment; filename="${path.basename(archivo)}"` });
  },
  'GET /api/respaldo.json': (req, res) => {
    const d = new Date().toISOString().slice(0, 10);
    responder(res, 200, JSON.stringify(bd.todo()), 'application/json', { 'Content-Disposition': `attachment; filename="cafe-${d}.json"` });
  },
  'POST /api/abrir-carpeta': () => { abrir(bd.carpetaRespaldos); return { ok: true }; },
};

function abrir(destino) {
  const cmd = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'explorer' : 'xdg-open';
  execFile(cmd, [destino], () => { });
}

const servidor = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  // Defensa básica: solo aceptar peticiones dirigidas a este mismo computador.
  const host = (req.headers.host || '').split(':')[0];
  if (!['localhost', '127.0.0.1'].includes(host)) return responder(res, 403, { error: 'Acceso no permitido' });
  if (req.method !== 'GET' && req.headers.origin && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.origin)) return responder(res, 403, { error: 'Origen no permitido' });

  const ruta = rutas[`${req.method} ${url.pathname}`];
  if (ruta) {
    try { const r = await ruta(req, res); if (r !== undefined && !res.writableEnded) responder(res, 200, r); }
    catch (e) { if (!e.status) console.error(e); responder(res, e.status || 500, { error: e.message }); }
    return;
  }
  if (url.pathname.startsWith('/api/')) return responder(res, 404, { error: 'No existe' });
  if (req.method !== 'GET') return responder(res, 405, { error: 'Método no permitido' });
  const archivo = path.normalize(path.join(PUBLICO, url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname)));
  if (!archivo.startsWith(PUBLICO + path.sep) || !fs.existsSync(archivo) || fs.statSync(archivo).isDirectory()) return responder(res, 404, 'No encontrado', 'text/plain; charset=utf-8');
  responder(res, 200, fs.readFileSync(archivo), TIPOS[path.extname(archivo)] || 'application/octet-stream');
});

// Respaldo automático: al iniciar y cada 6 horas (uno por día; se guardan 30 días).
function respaldoDiario() { try { bd.respaldar(); } catch (e) { console.error('Error en el respaldo automático:', e.message); } }
respaldoDiario(); setInterval(respaldoDiario, 6 * 3600 * 1000).unref();

function iniciar(puerto, intentos = 10) {
  servidor.once('error', e => {
    if (e.code === 'EADDRINUSE' && intentos > 0) {
      // ¿Ya hay una copia de la app corriendo en ese puerto? Entonces solo abrir el navegador.
      http.get({ host: '127.0.0.1', port: puerto, path: '/api/estado' }, r => {
        if (r.statusCode === 200) { console.log(`La app ya estaba abierta en http://localhost:${puerto}`); if (process.argv.includes('--abrir')) abrir(`http://localhost:${puerto}`); process.exit(0); }
        else iniciar(puerto + 1, intentos - 1);
      }).on('error', () => iniciar(puerto + 1, intentos - 1));
    } else { console.error(e.message); process.exit(1); }
  });
  servidor.listen(puerto, '127.0.0.1', () => {
    const u = `http://localhost:${puerto}`;
    console.log(`\n  Café · Gestión está funcionando en ${u}\n  Datos: ${bd.archivo}\n  Respaldos automáticos: ${bd.carpetaRespaldos}\n\n  Deja esta ventana abierta mientras usas la app. Para cerrarla: Ctrl + C\n`);
    if (process.argv.includes('--abrir')) abrir(u);
  });
}
iniciar(PUERTO);

for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { try { bd.db.close(); } catch { } process.exit(0); });
