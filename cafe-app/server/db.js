'use strict';
// Base de datos SQLite: esquema, conversión entre filas y objetos de la app,
// escritura transaccional con auditoría y respaldos.
const { DatabaseSync } = require('node:sqlite');
const fs = require('node:fs');
const path = require('node:path');

// Tipos: t = texto, i = entero, r = real, b = booleano, j = JSON
const TABLAS = {
  cuentas: { cols: { id: 't', nombre: 't', saldoInicial: 'r' } },
  productos: { cols: { id: 't', nombre: 't', presentacion: 't', gramos: 'i', precio: 'r', costo: 'r', stockMin: 'i', activo: 'b' } },
  clientes: { cols: { id: 't', nombre: 't', telefono: 't', zona: 't', direccion: 't', lat: 'r', lng: 'r', nota: 't', creado: 't' } },
  mensajeros: { cols: { id: 't', nombre: 't', telefono: 't', tarifa: 'r' } },
  compras: {
    cols: { id: 't', fecha: 't', proveedor: 't', cuentaId: 't', nota: 't' },
    hijos: { tabla: 'compra_items', fk: 'compra_id', campo: 'items', cols: { productoId: 't', cant: 'r', costo: 'r' } },
  },
  pedidos: {
    cols: {
      id: 't', num: 'i', clienteId: 't', fecha: 't', hora: 't', canal: 't', franja: 't', descuento: 'r', domicilio: 'r', costoEnvio: 'r',
      mensajeroId: 't', metodo: 't', pagado: 'b', fechaPago: 't', cuentaId: 't', estado: 't', motivoCancelacion: 't', nota: 't',
      zona: 't', lat: 'r', lng: 'r', rutaId: 't', orden: 'i', tSalida: 't', tEntrega: 't', liquidado: 'b',
    },
    hijos: { tabla: 'pedido_items', fk: 'pedido_id', campo: 'items', cols: { productoId: 't', cant: 'r', precio: 'r' } },
  },
  gastos: { cols: { id: 't', fecha: 't', categoria: 't', descripcion: 't', valor: 'r', cuentaId: 't', canal: 't', recurrente: 'b' } },
  ajustes: { cols: { id: 't', fecha: 't', productoId: 't', cant: 'r', motivo: 't', nota: 't' } },
  movimientos: { cols: { id: 't', fecha: 't', tipo: 't', cuentaId: 't', cuentaDestinoId: 't', valor: 'r', nota: 't' } },
  pagosMensajero: { tabla: 'pagos_mensajero', cols: { id: 't', fecha: 't', mensajeroId: 't', valor: 'r', cuentaId: 't', pedidoIds: 'j' } },
  arqueos: { cols: { id: 't', fecha: 't', cuentaId: 't', esperado: 'r', contado: 'r', diferencia: 'r', nota: 't' } },
};
// Orden de inserción (padres antes que hijos); el borrado va al revés.
const ORDEN = ['cuentas', 'productos', 'clientes', 'mensajeros', 'compras', 'pedidos', 'gastos', 'ajustes', 'movimientos', 'pagosMensajero', 'arqueos'];
const snake = k => k.replace(/[A-Z]/g, c => '_' + c.toLowerCase());
const nombreTabla = col => TABLAS[col].tabla || snake(col);
const SQLTIPO = { t: 'TEXT', i: 'INTEGER', r: 'REAL', b: 'INTEGER', j: 'TEXT' };

const REFERENCIAS = {
  'compras.cuentaId': 'cuentas', 'compra_items.productoId': 'productos',
  'pedidos.clienteId': 'clientes', 'pedidos.mensajeroId': 'mensajeros', 'pedidos.cuentaId': 'cuentas', 'pedido_items.productoId': 'productos',
  'gastos.cuentaId': 'cuentas', 'ajustes.productoId': 'productos', 'movimientos.cuentaId': 'cuentas', 'movimientos.cuentaDestinoId': 'cuentas',
  'pagosMensajero.mensajeroId': 'mensajeros', 'pagosMensajero.cuentaId': 'cuentas', 'arqueos.cuentaId': 'cuentas',
};

function esquema() {
  const sql = ['PRAGMA journal_mode = WAL;', 'PRAGMA foreign_keys = ON;',
    'CREATE TABLE IF NOT EXISTS config (clave TEXT PRIMARY KEY, valor TEXT NOT NULL);',
    'CREATE TABLE IF NOT EXISTS bitacora (id INTEGER PRIMARY KEY AUTOINCREMENT, t TEXT NOT NULL, accion TEXT NOT NULL, detalle TEXT);',
    // Auditoría técnica: cada cambio con el antes y el después. La app no tiene cómo borrarla.
    'CREATE TABLE IF NOT EXISTS cambios (id INTEGER PRIMARY KEY AUTOINCREMENT, t TEXT NOT NULL, coleccion TEXT NOT NULL, registro TEXT NOT NULL, operacion TEXT NOT NULL, antes TEXT, despues TEXT);',
    'CREATE TRIGGER IF NOT EXISTS cambios_inmutables_u BEFORE UPDATE ON cambios BEGIN SELECT RAISE(ABORT, \'La auditoría no se puede modificar\'); END;',
    'CREATE TRIGGER IF NOT EXISTS cambios_inmutables_d BEFORE DELETE ON cambios BEGIN SELECT RAISE(ABORT, \'La auditoría no se puede borrar\'); END;'];
  for (const col of ORDEN) {
    const T = TABLAS[col], tabla = nombreTabla(col);
    const defs = Object.entries(T.cols).map(([k, t]) => {
      let d = `${snake(k)} ${SQLTIPO[t]}${k === 'id' ? ' PRIMARY KEY' : ''}`;
      const ref = REFERENCIAS[`${col}.${k}`]; if (ref) d += ` REFERENCES ${nombreTabla(ref)}(id)`;
      if (col === 'pedidos' && k === 'num') d += ' UNIQUE NOT NULL';
      return d;
    });
    sql.push(`CREATE TABLE IF NOT EXISTS ${tabla} (${defs.join(', ')});`);
    if (T.hijos) {
      const H = T.hijos;
      const hd = Object.entries(H.cols).map(([k, t]) => { let d = `${snake(k)} ${SQLTIPO[t]}`; const ref = REFERENCIAS[`${H.tabla}.${k}`]; if (ref) d += ` REFERENCES ${nombreTabla(ref)}(id)`; return d; });
      sql.push(`CREATE TABLE IF NOT EXISTS ${H.tabla} (${H.fk} TEXT NOT NULL REFERENCES ${tabla}(id) ON DELETE CASCADE, linea INTEGER NOT NULL, ${hd.join(', ')}, PRIMARY KEY (${H.fk}, linea));`);
    }
  }
  sql.push('CREATE INDEX IF NOT EXISTS ix_pedidos_fecha ON pedidos(fecha);', 'CREATE INDEX IF NOT EXISTS ix_gastos_fecha ON gastos(fecha);', 'CREATE INDEX IF NOT EXISTS ix_pedidos_cliente ON pedidos(cliente_id);');
  return sql.join('\n');
}

const aSql = (v, t) => {
  if (v === undefined || v === null || v === '') return null;
  if (t === 'b') return v ? 1 : 0;
  if (t === 'i') { const n = Math.round(Number(v)); return Number.isFinite(n) ? n : null; }
  if (t === 'r') { const n = Number(v); return Number.isFinite(n) ? n : null; }
  if (t === 'j') return JSON.stringify(v);
  return String(v);
};
const deSql = (v, t) => {
  if (v === null || v === undefined) return t === 'b' ? false : null;
  if (t === 'b') return !!v;
  if (t === 'j') { try { return JSON.parse(v); } catch { return null; } }
  return v;
};

class BaseDatos {
  constructor(carpeta) {
    this.carpeta = carpeta;
    this.carpetaRespaldos = path.join(carpeta, 'respaldos');
    fs.mkdirSync(this.carpetaRespaldos, { recursive: true });
    this.archivo = path.join(carpeta, 'cafe.db');
    this.db = new DatabaseSync(this.archivo);
    this.db.exec(esquema());
    this.st = {};
  }
  prep(sql) { return this.st[sql] ||= this.db.prepare(sql); }
  tx(fn) {
    this.db.exec('BEGIN IMMEDIATE');
    try { const r = fn(); this.db.exec('COMMIT'); return r; } catch (e) { this.db.exec('ROLLBACK'); throw e; }
  }

  leer(col, id) {
    const T = TABLAS[col], tabla = nombreTabla(col);
    const filas = id ? [this.prep(`SELECT * FROM ${tabla} WHERE id = ?`).get(id)].filter(Boolean) : this.prep(`SELECT * FROM ${tabla}`).all();
    let hijos = {};
    if (T.hijos && filas.length) {
      const H = T.hijos;
      const hs = id ? this.prep(`SELECT * FROM ${H.tabla} WHERE ${H.fk} = ? ORDER BY linea`).all(id) : this.prep(`SELECT * FROM ${H.tabla} ORDER BY ${H.fk}, linea`).all();
      for (const h of hs) (hijos[h[H.fk]] ||= []).push(Object.fromEntries(Object.entries(H.cols).map(([k, t]) => [k, deSql(h[snake(k)], t)])));
    }
    const objs = filas.map(f => {
      const o = {};
      for (const [k, t] of Object.entries(T.cols)) { const v = deSql(f[snake(k)], t); if (v !== null) o[k] = v; }
      if (T.hijos) o[T.hijos.campo] = hijos[o.id] || [];
      return o;
    });
    return id ? objs[0] || null : objs;
  }
  leerConfig() {
    const o = {};
    for (const f of this.prep('SELECT clave, valor FROM config').all()) { try { o[f.clave] = JSON.parse(f.valor); } catch { } }
    return o;
  }
  todo() {
    const r = { version: 1, config: this.leerConfig() };
    for (const col of ORDEN) r[col] = this.leer(col);
    r.bitacora = this.prep('SELECT t, accion, detalle FROM (SELECT * FROM bitacora ORDER BY id DESC LIMIT 1000) ORDER BY id').all().map(x => ({ ...x }));
    return r;
  }

  validar(col, o) {
    const err = m => { const e = new Error(m); e.status = 400; throw e; };
    if (!o || typeof o !== 'object' || !o.id) err(`Registro inválido en ${col}`);
    const fecha = f => !f || /^\d{4}-\d{2}-\d{2}$/.test(f) || err(`Fecha inválida en ${col}: ${f}`);
    if ('fecha' in o) fecha(o.fecha);
    const noNeg = (...ks) => ks.forEach(k => { if (o[k] != null && Number(o[k]) < 0) err(`${k} no puede ser negativo`); });
    if (col === 'pedidos') {
      if (!o.clienteId) err('El pedido no tiene cliente');
      if (!Array.isArray(o.items) || !o.items.length) err('El pedido no tiene productos');
      if (!['pendiente', 'en ruta', 'entregado', 'cancelado'].includes(o.estado)) err('Estado de pedido inválido');
      noNeg('descuento', 'domicilio', 'costoEnvio');
      o.items.forEach(i => { if (!(Number(i.cant) > 0)) err('Cantidad inválida en el pedido'); if (Number(i.precio) < 0) err('Precio negativo'); });
    }
    if (col === 'compras') {
      if (!o.proveedor) err('La compra no tiene proveedor');
      if (!Array.isArray(o.items) || !o.items.length) err('La compra no tiene productos');
      o.items.forEach(i => { if (!(Number(i.cant) > 0)) err('Cantidad inválida en la compra'); if (Number(i.costo) < 0) err('Costo negativo'); });
    }
    if (col === 'gastos') { if (!(Number(o.valor) > 0)) err('El gasto debe tener un valor mayor a 0'); if (!o.categoria) err('El gasto no tiene categoría'); }
    if (col === 'productos') { if (!o.nombre) err('El producto no tiene nombre'); noNeg('precio', 'costo'); }
    if (col === 'clientes' && !o.nombre) err('El cliente no tiene nombre');
    if (col === 'movimientos' && !['aporte', 'retiro', 'transferencia', 'ajuste'].includes(o.tipo)) err('Tipo de movimiento inválido');
  }

  _escribir(col, o) {
    const T = TABLAS[col], tabla = nombreTabla(col);
    const ks = Object.keys(T.cols);
    this.prep(`INSERT INTO ${tabla} (${ks.map(snake).join(', ')}) VALUES (${ks.map(() => '?').join(', ')})
      ON CONFLICT(id) DO UPDATE SET ${ks.filter(k => k !== 'id').map(k => `${snake(k)} = excluded.${snake(k)}`).join(', ')}`)
      .run(...ks.map(k => aSql(o[k], T.cols[k])));
    if (T.hijos) {
      const H = T.hijos, hk = Object.keys(H.cols);
      this.prep(`DELETE FROM ${H.tabla} WHERE ${H.fk} = ?`).run(o.id);
      const ins = this.prep(`INSERT INTO ${H.tabla} (${H.fk}, linea, ${hk.map(snake).join(', ')}) VALUES (?, ?, ${hk.map(() => '?').join(', ')})`);
      (o[H.campo] || []).forEach((h, i) => ins.run(o.id, i, ...hk.map(k => aSql(h[k], H.cols[k]))));
    }
  }
  _auditar(col, id, op, antes, despues) {
    this.prep('INSERT INTO cambios (t, coleccion, registro, operacion, antes, despues) VALUES (?, ?, ?, ?, ?, ?)')
      .run(new Date().toISOString(), col, String(id), op, antes ? JSON.stringify(antes) : null, despues ? JSON.stringify(despues) : null);
  }

  // Aplica un lote de cambios en una sola transacción: o entra todo o nada.
  aplicar({ ops = [], config, bitacora = [] }) {
    return this.tx(() => {
      const puts = ops.filter(o => o.op === 'put').sort((a, b) => ORDEN.indexOf(a.col) - ORDEN.indexOf(b.col));
      const dels = ops.filter(o => o.op === 'del').sort((a, b) => ORDEN.indexOf(b.col) - ORDEN.indexOf(a.col));
      for (const o of [...puts, ...dels]) if (!TABLAS[o.col]) { const e = new Error(`Colección desconocida: ${o.col}`); e.status = 400; throw e; }
      for (const o of puts) {
        this.validar(o.col, o.data);
        const antes = this.leer(o.col, o.data.id);
        this._escribir(o.col, o.data);
        this._auditar(o.col, o.data.id, antes ? 'modificar' : 'crear', antes, o.data);
      }
      for (const o of dels) {
        const antes = this.leer(o.col, o.id); if (!antes) continue;
        try { this.prep(`DELETE FROM ${nombreTabla(o.col)} WHERE id = ?`).run(o.id); }
        catch (e) { const er = new Error(/FOREIGN KEY/.test(e.message) ? 'No se puede borrar: hay otros registros que dependen de este.' : e.message); er.status = 409; throw er; }
        this._auditar(o.col, o.id, 'eliminar', antes, null);
      }
      if (config) {
        const antes = this.leerConfig();
        const up = this.prep('INSERT INTO config (clave, valor) VALUES (?, ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor');
        for (const [k, v] of Object.entries(config)) up.run(k, JSON.stringify(v));
        this._auditar('config', 'config', 'modificar', antes, config);
      }
      const ins = this.prep('INSERT INTO bitacora (t, accion, detalle) VALUES (?, ?, ?)');
      for (const b of bitacora) ins.run(b.t || new Date().toISOString(), String(b.accion || ''), String(b.detalle || ''));
      return { ok: true, aplicados: ops.length };
    });
  }

  // Reemplaza todos los datos (importar respaldo, demo o borrar todo). Respalda antes.
  reemplazar(datos, motivo) {
    this.respaldar('antes-de-' + motivo);
    this.tx(() => {
      for (const col of [...ORDEN].reverse()) { const T = TABLAS[col]; if (T.hijos) this.db.exec(`DELETE FROM ${T.hijos.tabla}`); this.db.exec(`DELETE FROM ${nombreTabla(col)}`); }
      this.db.exec('DELETE FROM config');
      for (const col of ORDEN) for (const o of datos[col] || []) { this.validar(col, o); this._escribir(col, o); }
      const up = this.prep('INSERT INTO config (clave, valor) VALUES (?, ?)');
      for (const [k, v] of Object.entries(datos.config || {})) up.run(k, JSON.stringify(v));
      for (const b of datos.bitacora || []) this.prep('INSERT INTO bitacora (t, accion, detalle) VALUES (?, ?, ?)').run(b.t, b.accion, b.detalle || '');
      this._auditar('*', '*', 'reemplazar todo', null, { motivo });
      this.prep('INSERT INTO bitacora (t, accion, detalle) VALUES (?, ?, ?)').run(new Date().toISOString(), 'reemplazó todos los datos', motivo);
    });
  }

  respaldar(sufijo = '') {
    const d = new Date(), p = n => String(n).padStart(2, '0');
    const nombre = `cafe-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}${sufijo ? '-' + sufijo + '-' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds()) : ''}.db`;
    const destino = path.join(this.carpetaRespaldos, nombre);
    if (fs.existsSync(destino)) fs.rmSync(destino);
    this.db.exec(`VACUUM INTO '${destino.replace(/'/g, "''")}'`);
    // Conserva los últimos 30 respaldos diarios y 20 de los automáticos previos a reemplazos.
    const lista = this.respaldos();
    const diarios = lista.filter(r => /^cafe-\d{4}-\d{2}-\d{2}\.db$/.test(r.nombre)), otros = lista.filter(r => !diarios.includes(r));
    for (const r of [...diarios.slice(30), ...otros.slice(20)]) fs.rmSync(path.join(this.carpetaRespaldos, r.nombre));
    return destino;
  }
  respaldos() {
    return fs.readdirSync(this.carpetaRespaldos).filter(f => f.endsWith('.db'))
      .map(nombre => { const s = fs.statSync(path.join(this.carpetaRespaldos, nombre)); return { nombre, fecha: s.mtime.toISOString(), tamano: s.size }; })
      .sort((a, b) => b.fecha.localeCompare(a.fecha));
  }
  cambios(limite = 200) { return this.prep('SELECT * FROM cambios ORDER BY id DESC LIMIT ?').all(limite).map(x => ({ ...x })); }
  vacia() { return !this.prep('SELECT COUNT(*) n FROM cuentas').get().n; }
}

module.exports = { BaseDatos, TABLAS, ORDEN };
