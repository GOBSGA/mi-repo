// Datos y cálculos contables básicos.

const CATEGORIAS_GASTO = ['Arriendo', 'Nómina', 'Publicidad', 'Empaques', 'Servicios públicos',
  'Internet y teléfono', 'Transporte', 'Mantenimiento', 'Impuestos', 'Comisiones bancarias', 'Otros'];
const CANALES = ['WhatsApp', 'Instagram', 'Referido', 'Página web', 'Otro'];
const METODOS = ['Efectivo', 'Contraentrega', 'Transferencia', 'Nequi', 'Daviplata'];
const ESTADOS = ['pendiente', 'en ruta', 'entregado', 'cancelado'];
const FRANJAS = { cualquiera: 'Cualquier hora', manana: 'Mañana (8–12)', tarde: 'Tarde (12–18)' };

function nuevoDB() {
  return {
    version: 1,
    config: {
      empresa: 'Mi Café', siguientePedido: 1, categorias: CATEGORIAS_GASTO.slice(),
      bodega: { zona: '', lat: null, lng: null, direccion: '' },
      margenMin: 30, leadTime: 5, cobertura: 15, minutosParada: 7, factorVehiculo: 1,
      metodoCuenta: { Efectivo: 'efectivo', Contraentrega: 'efectivo', Transferencia: 'banco', Nequi: 'nequi', Daviplata: 'nequi' },
      ultimoRespaldo: null, demo: false,
    },
    productos: [
      { id: 'p500', nombre: 'Café tostado y molido', presentacion: '500 g', gramos: 500, precio: 29900, costo: 0, stockMin: 10, activo: true },
      { id: 'p250', nombre: 'Café tostado y molido', presentacion: '250 g', gramos: 250, precio: 16600, costo: 0, stockMin: 10, activo: true },
    ],
    proveedores: [], clientes: [], mensajeros: [],
    cuentas: [
      { id: 'efectivo', nombre: 'Efectivo', saldoInicial: 0 },
      { id: 'banco', nombre: 'Banco', saldoInicial: 0 },
      { id: 'nequi', nombre: 'Nequi / Daviplata', saldoInicial: 0 },
    ],
    compras: [], pedidos: [], gastos: [], ajustes: [], movimientos: [],
    pagosMensajero: [], arqueos: [], bitacora: [],
  };
}

// Los datos viven en el servidor local (SQLite). La app mantiene una copia en
// memoria para calcular rápido y envía al servidor solo lo que cambió.
const COLECCIONES = ['cuentas', 'productos', 'clientes', 'mensajeros', 'compras', 'pedidos', 'gastos', 'ajustes', 'movimientos', 'pagosMensajero', 'arqueos'];
let db, _snap = null, _bitacoraPend = [], _cola = Promise.resolve(), _errorSync = null;

async function api(metodo, ruta, cuerpo) {
  const r = await fetch(ruta, { method: metodo, headers: cuerpo ? { 'Content-Type': 'application/json' } : {}, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || `Error ${r.status}`);
  return d;
}
function normalizar(d) {
  const base = nuevoDB();
  for (const k of Object.keys(base)) if (d[k] === undefined) d[k] = base[k];
  d.config = Object.assign(base.config, d.config);
  d.config.bodega = Object.assign(base.config.bodega, d.config.bodega);
  d.config.metodoCuenta = Object.assign(base.config.metodoCuenta, d.config.metodoCuenta);
  return d;
}
function foto() {
  const f = { config: JSON.stringify(db.config) };
  for (const c of COLECCIONES) f[c] = new Map(db[c].map(o => [o.id, JSON.stringify(o)]));
  return f;
}
async function cargar() {
  const d = await api('GET', '/api/datos');
  if (!d.cuentas.length && !d.productos.length && !d.pedidos.length) {
    // Primera vez: crear la estructura inicial en la base de datos.
    await api('POST', '/api/importar', { ...nuevoDB(), _motivo: 'inicio' });
    return cargar();
  }
  db = normalizar(d); _snap = foto(); _memo.clear();
}
function guardar() {
  _memo.clear();
  _cola = _cola.then(sincronizar);
  return _cola;
}
async function sincronizar() {
  const ahora = foto(), ops = [];
  for (const c of COLECCIONES) {
    for (const [id, js] of ahora[c]) if (_snap[c].get(id) !== js) ops.push({ op: 'put', col: c, data: JSON.parse(js) });
    for (const id of _snap[c].keys()) if (!ahora[c].has(id)) ops.push({ op: 'del', col: c, id });
  }
  const config = ahora.config !== _snap.config ? db.config : undefined;
  const bitacora = _bitacoraPend.splice(0);
  if (!ops.length && !config && !bitacora.length) return;
  try {
    await api('POST', '/api/cambios', { ops, config, bitacora });
    _snap = ahora; _errorSync = null;
  } catch (e) {
    _errorSync = e.message;
    // El servidor rechazó el cambio: volver al estado guardado para no mostrar datos que no existen.
    try { await cargar(); } catch { }
    if (typeof render === 'function') render();
    alert('No se pudo guardar: ' + e.message);
  }
}
async function reemplazarTodo(datos, motivo) {
  await _cola;
  await api('POST', '/api/importar', { ...datos, _motivo: motivo });
  await cargar();
}
// Bitácora: registra cada acción importante. Se guarda en el servidor y no se puede editar.
function log(accion, detalle) {
  const b = { t: new Date().toISOString(), accion, detalle };
  db.bitacora.push(b); _bitacoraPend.push(b);
}

// ---------- utilidades ----------
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const fmt = n => (n < 0 ? '-$' : '$') + Math.abs(Math.round(n || 0)).toLocaleString('es-CO');
const fmtN = (n, d = 0) => (n || 0).toLocaleString('es-CO', { maximumFractionDigits: d, minimumFractionDigits: 0 });
const pct = n => (isFinite(n) ? fmtN(n * 100, 1) + '%' : '—');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function isoLocal(d) { const x = new Date(d); x.setMinutes(x.getMinutes() - x.getTimezoneOffset()); return x.toISOString().slice(0, 10); }
const hoy = () => isoLocal(new Date());
const parseF = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const sumarDias = (s, n) => { const d = parseF(s); d.setDate(d.getDate() + n); return isoLocal(d); };
const difDias = (a, b) => Math.round((parseF(b) - parseF(a)) / 86400000);
const mesDe = f => f.slice(0, 7);
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const nombreMes = mk => { const [y, m] = mk.split('-'); return MESES[+m - 1] + ' ' + y.slice(2); };
const fechaCorta = f => { const d = parseF(f); return d.getDate() + ' ' + MESES[d.getMonth()]; };
function mesesAtras(n, desde = hoy()) {
  const d = parseF(desde.slice(0, 7) + '-01'); const out = [];
  for (let i = n - 1; i >= 0; i--) { const x = new Date(d.getFullYear(), d.getMonth() - i, 1); out.push(isoLocal(x).slice(0, 7)); }
  return out;
}
const sum = (a, f = x => x) => a.reduce((s, x) => s + (f(x) || 0), 0);
const media = a => a.length ? sum(a) / a.length : 0;
const desv = a => { if (a.length < 2) return 0; const m = media(a); return Math.sqrt(sum(a, x => (x - m) ** 2) / (a.length - 1)); };
const mediana = a => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); const k = s.length >> 1; return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2; };
const porId = (arr, id) => arr.find(x => x.id === id);
const prod = id => porId(db.productos, id);
const cliente = id => porId(db.clientes, id);
const mensajero = id => porId(db.mensajeros, id);
const nombreProd = p => p ? `${p.nombre} ${p.presentacion}` : '(producto borrado)';

// ---------- cálculos ----------
const _memo = new Map();
function memo(k, fn) { if (!_memo.has(k)) _memo.set(k, fn()); return _memo.get(k); }

const activos = () => db.pedidos.filter(p => p.estado !== 'cancelado');

function stock(pid) {
  return memo('stock' + pid, () =>
    sum(db.compras, c => sum(c.items.filter(i => i.productoId === pid), i => +i.cant)) +
    sum(db.ajustes.filter(a => a.productoId === pid), a => +a.cant) -
    sum(activos(), p => sum(p.items.filter(i => i.productoId === pid), i => +i.cant)));
}
// Costo promedio ponderado de las compras hasta la fecha dada.
function costoProm(pid, fecha = '9999-12-31') {
  return memo('cp' + pid + fecha, () => {
    let u = 0, v = 0;
    for (const c of db.compras) if (c.fecha <= fecha) for (const i of c.items) if (i.productoId === pid) { u += +i.cant; v += i.cant * i.costo; }
    if (!u) for (const c of db.compras) for (const i of c.items) if (i.productoId === pid) { u += +i.cant; v += i.cant * i.costo; }
    return u ? v / u : (prod(pid)?.costo || 0);
  });
}
const pSubtotal = p => sum(p.items, i => i.cant * i.precio);
const pNeto = p => pSubtotal(p) - (+p.descuento || 0);
const pTotal = p => pNeto(p) + (+p.domicilio || 0);
const pCosto = p => sum(p.items, i => i.cant * costoProm(i.productoId, p.fecha));
const pUnidades = p => sum(p.items, i => +i.cant);
const pZona = p => p.zona || cliente(p.clienteId)?.zona || '';
const totalCompra = c => sum(c.items, i => i.cant * i.costo);

function resumen(desde, hasta) {
  const ps = activos().filter(p => p.fecha >= desde && p.fecha <= hasta);
  const gs = db.gastos.filter(g => g.fecha >= desde && g.fecha <= hasta);
  const ventas = sum(ps, pNeto), domIng = sum(ps, p => +p.domicilio), costo = sum(ps, pCosto);
  const envios = sum(ps, p => +p.costoEnvio), descuentos = sum(ps, p => +p.descuento);
  const porCat = {}; for (const g of gs) porCat[g.categoria] = (porCat[g.categoria] || 0) + +g.valor;
  const gastos = sum(gs, g => +g.valor);
  const ingresos = ventas + domIng, bruta = ventas - costo, neta = ingresos - costo - envios - gastos;
  return { pedidos: ps.length, unidades: sum(ps, pUnidades), ventas, domIng, ingresos, costo, bruta, envios, descuentos, porCat, gastos, neta, margenBruto: ventas ? bruta / ventas : 0, margenNeto: ingresos ? neta / ingresos : 0 };
}
const finMes = mk => { const [y, m] = mk.split('-').map(Number); return isoLocal(new Date(y, m, 0)); };
const resumenMes = mk => memo('rm' + mk, () => resumen(mk + '-01', finMes(mk)));

// Flujos de dinero por cuenta (caja real, no causación).
function flujos() {
  return memo('flujos', () => {
    const f = [];
    for (const p of db.pedidos) if (p.pagado && p.estado !== 'cancelado')
      f.push({ fecha: p.fechaPago || p.fecha, cuentaId: p.cuentaId || db.config.metodoCuenta[p.metodo] || 'efectivo', valor: pTotal(p), tipo: 'Venta', detalle: `Pedido #${p.num} · ${cliente(p.clienteId)?.nombre || ''}` });
    for (const c of db.compras) f.push({ fecha: c.fecha, cuentaId: c.cuentaId, valor: -totalCompra(c), tipo: 'Compra', detalle: c.proveedor || 'Proveedor' });
    for (const g of db.gastos) f.push({ fecha: g.fecha, cuentaId: g.cuentaId, valor: -g.valor, tipo: 'Gasto', detalle: `${g.categoria} · ${g.descripcion || ''}` });
    for (const pm of db.pagosMensajero) f.push({ fecha: pm.fecha, cuentaId: pm.cuentaId, valor: -pm.valor, tipo: 'Pago mensajero', detalle: mensajero(pm.mensajeroId)?.nombre || '' });
    for (const m of db.movimientos) {
      if (m.tipo === 'aporte') f.push({ fecha: m.fecha, cuentaId: m.cuentaId, valor: +m.valor, tipo: 'Aporte', detalle: m.nota || '' });
      if (m.tipo === 'retiro') f.push({ fecha: m.fecha, cuentaId: m.cuentaId, valor: -m.valor, tipo: 'Retiro', detalle: m.nota || '' });
      if (m.tipo === 'transferencia') {
        f.push({ fecha: m.fecha, cuentaId: m.cuentaId, valor: -m.valor, tipo: 'Transferencia', detalle: m.nota || '' });
        f.push({ fecha: m.fecha, cuentaId: m.cuentaDestinoId, valor: +m.valor, tipo: 'Transferencia', detalle: m.nota || '' });
      }
      if (m.tipo === 'ajuste') f.push({ fecha: m.fecha, cuentaId: m.cuentaId, valor: +m.valor, tipo: 'Ajuste por arqueo', detalle: m.nota || '' });
    }
    return f.sort((a, b) => a.fecha < b.fecha ? -1 : 1);
  });
}
const saldoCuenta = (cid, hasta = '9999-12-31') => (+porId(db.cuentas, cid)?.saldoInicial || 0) + sum(flujos().filter(x => x.cuentaId === cid && x.fecha <= hasta), x => x.valor);
const saldoTotal = () => sum(db.cuentas, c => saldoCuenta(c.id));
const porCobrar = () => activos().filter(p => !p.pagado);
const valorInventario = () => sum(db.productos, p => Math.max(0, stock(p.id)) * costoProm(p.id));
// Lo que se le debe a los mensajeros: envíos entregados aún no liquidados.
const deudaMensajero = mid => sum(db.pedidos.filter(p => p.mensajeroId === mid && p.estado === 'entregado' && !p.liquidado), p => +p.costoEnvio);
