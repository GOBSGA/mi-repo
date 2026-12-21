// Interfaz: navegación, pantallas y formularios.
let vista = 'inicio';
const sub = { analisis: 'pronostico', asesorArea: 'Todas', pedidosMes: mesDe(hoy()), pedidosEstado: '', pedidosBuscar: '', gastosMes: '', clientesEstado: '', anio: '' };
let planActual = null;

const NAV = [
  ['General', [['inicio', 'Resumen'], ['asesor', 'Alertas']]],
  ['Operación', [['pedidos', 'Pedidos'], ['despachos', 'Despachos y rutas'], ['inventario', 'Inventario'], ['compras', 'Compras'], ['clientes', 'Clientes']]],
  ['Finanzas', [['gastos', 'Gastos'], ['caja', 'Caja y bancos'], ['contabilidad', 'Contabilidad']]],
  ['Análisis', [['analisis', 'Pronósticos y zonas']]],
  ['Sistema', [['config', 'Configuración']]],
];
const TITULOS = Object.fromEntries(NAV.flatMap(g => g[1]));

function ir(v) { vista = v; render(); window.scrollTo(0, 0); }
function render() {
  const recs = recomendaciones();
  const crit = recs.filter(r => r.nivel === 'critico').length, aten = recs.filter(r => r.nivel === 'alerta').length;
  document.getElementById('nav').innerHTML = `<div class="marca"><div class="empresa">${esc(db.config.empresa)}</div><div class="producto">Gestión comercial y contable</div></div>` +
    NAV.map(([grupo, items]) => `<div class="grupo">${grupo}</div>` + items.map(([id, n]) => `<a class="${vista === id ? 'activo' : ''}" onclick="ir('${id}')">${n}${id === 'asesor' && (crit || aten) ? `<span class="badge ${crit ? 'crit' : ''}">${crit + aten}</span>` : ''}</a>`).join('')).join('') +
    `<div class="pie-nav">${_errorSync ? '<span class="neg">Error al guardar</span>' : 'Guardado en base de datos local'}</div>`;
  document.getElementById('demo').innerHTML = db.config.demo ? '<div class="demo-banda">Datos de demostración. Bórrelos en Configuración antes de registrar información real.</div>' : '';
  document.getElementById('main').innerHTML = (VISTAS[vista] || VISTAS.inicio)();
  if (vista === 'config') verEstadoServidor();
  if (vista === 'pedidos') { const b = document.getElementById('buscar'); if (b && document.activeElement !== b && sub._foco) { b.focus(); b.setSelectionRange(b.value.length, b.value.length); sub._foco = false; } }
}
const encabezado = (titulo, subtitulo = '', acciones = '') => `<div class="encabezado"><div><h1>${titulo}</h1>${subtitulo ? `<p class="sub">${subtitulo}</p>` : ''}</div><div class="acciones">${acciones}</div></div>`;

// ---------- helpers de UI ----------
const val = id => document.getElementById(id)?.value ?? '';
const num = id => parseFloat(String(val(id)).replace(/[^\d.,-]/g, '').replace(/\./g, '').replace(',', '.')) || 0;
const chk = id => !!document.getElementById(id)?.checked;
const opts = (lista, sel) => lista.map(o => { const [v, t] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}" ${String(v) === String(sel ?? '') ? 'selected' : ''}>${esc(t)}</option>`; }).join('');
const zonaOpts = sel => opts([['', '— Selecciona —'], ...ZONAS.map(z => [z.id, z.nombre])], sel);
const cuentaOpts = sel => opts(db.cuentas.map(c => [c.id, c.nombre]), sel);
const prodOpts = sel => opts(db.productos.filter(p => p.activo !== false || p.id === sel).map(p => [p.id, nombreProd(p)]), sel);
const kpi = (l, v, n = '', cls = '') => `<div class="kpi"><div class="l">${l}</div><div class="v ${cls}">${v}</div>${n ? `<div class="n">${n}</div>` : ''}</div>`;
const chipEstado = e => `<span class="chip ${e.replace(' ', '')}">${e}</span>`;
function toast(m) { const t = document.createElement('div'); t.className = 'toast'; t.textContent = m; document.body.appendChild(t); setTimeout(() => t.remove(), 2600); }
function telWa(t) { let d = String(t || '').replace(/\D/g, ''); if (d.length === 10) d = '57' + d; return d; }
const waLink = (tel, msg) => `https://wa.me/${telWa(tel)}?text=${encodeURIComponent(msg)}`;

function modal(titulo, html, { guardar, texto = 'Guardar', alAbrir } = {}) {
  const f = document.createElement('div'); f.className = 'modal-fondo';
  f.innerHTML = `<div class="modal"><h2>${titulo}</h2><div>${html}</div><div class="pie"><button onclick="cerrarModal()">Cancelar</button>${guardar ? `<button class="prim" id="mGuardar">${texto}</button>` : ''}</div></div>`;
  document.body.appendChild(f);
  f.addEventListener('mousedown', e => { if (e.target === f) cerrarModal(); });
  if (guardar) f.querySelector('#mGuardar').onclick = () => { if (guardar() !== false) { cerrarModal(); guardar_y_render(); } };
  if (alAbrir) alAbrir();
  const pri = f.querySelector('input,select'); if (pri) pri.focus();
}
function cerrarModal() { document.querySelectorAll('.modal-fondo').forEach(m => m.remove()); }
function guardar_y_render() { guardar(); render(); }
document.addEventListener('keydown', e => { if (e.key === 'Escape') cerrarModal(); });

function listaRecs(recs, max) {
  if (!recs.length) return '<div class="vacio">Sin alertas.</div>';
  return `<table class="alertas">${recs.slice(0, max || recs.length).map(r => `<tr class="${r.nivel}"><td class="niv"><span class="nivel ${r.nivel}">${NIVELES[r.nivel].nombre}</span></td><td class="area">${esc(r.area)}</td>
    <td><div class="t">${esc(r.titulo)}</div><div class="d">${esc(r.detalle)}</div></td><td class="r">${r.ir ? `<button class="mini" onclick="ir('${r.ir}')">Abrir</button>` : ''}</td></tr>`).join('')}</table>`;
}

// ---------- pantallas ----------
const VISTAS = {};

VISTAS.inicio = () => {
  const mk = mesDe(hoy()), r = resumenMes(mk), pr = pronostico();
  const recs = recomendaciones();
  const meses = mesesAtras(6); const sig = pr.ok ? pr.mesSiguiente.mk : null;
  const etq = meses.map(nombreMes).concat(sig ? [nombreMes(sig)] : []);
  const vals = meses.map(m => resumenMes(m).ventas).concat(sig ? [pr.mesSiguiente.proyectado] : []);
  const cob = porCobrar();
  const pasos = [
    [!!bodegaCoord(), 'Ubicación de la bodega', "ir('config')"],
    [db.movimientos.some(m => m.tipo === 'aporte') || db.cuentas.some(c => +c.saldoInicial), 'Capital inicial', "formMov('aporte')"],
    [db.productos.every(p => p.activo === false || costoProm(p.id) > 0), 'Primera compra al proveedor', 'formCompra()'],
    [db.mensajeros.length > 0, 'Mensajeros', 'formMensajero()'],
    [db.gastos.some(g => g.recurrente), 'Gastos fijos del mes', 'formGasto()'],
    [db.pedidos.length > 0, 'Primer pedido', 'formPedido()'],
  ];
  const faltan = pasos.filter(p => !p[0]).length;
  const cuenta = n => recs.filter(x => x.nivel === n).length;
  return encabezado('Resumen', `${nombreMes(mk)} · corte al ${fechaCorta(hoy())}`, `<button class="prim" onclick="formPedido()">Nuevo pedido</button><button onclick="formCompra()">Compra</button><button onclick="formGasto()">Gasto</button>`) + `
  ${faltan && !db.config.demo ? `<div class="card"><h2>Configuración inicial · ${pasos.length - faltan} de ${pasos.length}</h2><table class="pasos">${pasos.map(([ok, t, fn]) => `<tr><td style="width:90px">${ok ? '<span class="chip ok">Listo</span>' : '<span class="chip">Pendiente</span>'}</td><td>${t}</td><td class="r">${ok ? '' : `<button class="mini" onclick="${fn}">Registrar</button>`}</td></tr>`).join('')}</table></div>` : ''}
  <div class="kpis">
    ${kpi('Ventas del mes', fmt(r.ventas), pr.ok ? `Proyección al cierre ${fmt(pr.mesActual.proyectado)}` : `${r.pedidos} pedidos`)}
    ${kpi('Utilidad neta del mes', fmt(r.neta), 'Margen ' + pct(r.margenNeto), r.neta < 0 ? 'neg' : '')}
    ${kpi('Pedidos / unidades', `${r.pedidos} / ${fmtN(r.unidades)}`, 'Ticket promedio ' + fmt(r.pedidos ? r.ventas / r.pedidos : 0))}
    ${kpi('Disponible', fmt(saldoTotal()), db.cuentas.map(c => `${c.nombre.split(' ')[0]} ${corto(saldoCuenta(c.id))}`).join(' · '), saldoTotal() < 0 ? 'neg' : '')}
    ${kpi('Cuentas por cobrar', fmt(sum(cob, pTotal)), cob.length + ' pedido(s)')}
    ${kpi('Inventario a costo', fmt(valorInventario()), db.productos.filter(p => p.activo !== false).map(p => `${p.presentacion}: ${fmtN(stock(p.id))} und`).join(' · '))}
  </div>
  <div class="grid-resumen">
    <div class="card"><div class="card-tit"><h2>Alertas prioritarias</h2><span class="muted">${cuenta('critico')} críticas · ${cuenta('alerta')} de atención · ${cuenta('oportunidad')} oportunidades</span><button class="mini" onclick="ir('asesor')">Ver todas</button></div>${listaRecs(recs, 6)}</div>
    <div class="card"><h2>Ventas por mes</h2>${gBarras({ etiquetas: etq, series: [{ nombre: 'Ventas', color: SERIE[0], valores: vals, proyectado: vals.map((_, i) => sig && i === vals.length - 1) }] })}</div>
  </div>`;
};

VISTAS.asesor = () => {
  const recs = recomendaciones(); const areas = ['Todas', ...new Set(recs.map(r => r.area))];
  const f = sub.asesorArea === 'Todas' ? recs : recs.filter(r => r.area === sub.asesorArea);
  return encabezado('Alertas', 'Se recalculan con cada registro: fugas de dinero, caja, inventario, zonas, clientes y entregas.') + `
  <div class="filtros">${areas.map(a => `<button class="${a === sub.asesorArea ? 'sel' : ''}" onclick="sub.asesorArea='${a}';render()">${a}${a !== 'Todas' ? ` <span class="muted">${recs.filter(r => r.area === a).length}</span>` : ''}</button>`).join('')}</div>
  <div class="card">${listaRecs(f)}</div>
  <details class="card"><summary>Metodología</summary>
  <table class="kv">
    <tr><td>Pronóstico de ventas</td><td>Suavizamiento exponencial de Holt (nivel y tendencia) sobre ventas semanales, con factor por día de la semana. Intervalo del 80%. Con menos de 4 semanas de datos la confianza es baja.</td></tr>
    <tr><td>Inventario</td><td>Venta diaria promedio ajustada por tendencia. Stock de seguridad = 1,65 × desviación diaria × √(días de entrega del proveedor). De ahí salen el punto de pedido y la cantidad sugerida.</td></tr>
    <tr><td>Fugas de dinero</td><td>Margen bajo el mínimo, domicilios subsidiados, cartera vencida, diferencias en arqueos, faltantes de inventario, gastos sobre su promedio + 2 desviaciones, gastos duplicados, descuentos, cancelaciones, registros eliminados y retorno de la publicidad.</td></tr>
    <tr><td>Zonas</td><td>Ventas, ganancia por pedido (margen + domicilio − envío) y variación de los últimos 30 días frente a los 30 anteriores.</td></tr>
    <tr><td>Clientes</td><td>Intervalo mediano entre compras de cada cliente: fecha esperada de la próxima compra y riesgo de abandono.</td></tr>
    <tr><td>Caja</td><td>Simulación de 60 días con ventas pronosticadas, costo de mercancía, domicilios y gastos fijos.</td></tr>
    <tr><td>Rutas</td><td>Reparto por sectores mejorado con movimientos e intercambios entre mensajeros; orden por vecino más cercano + 2-opt; hora de salida con perfil de velocidad por hora de Bogotá, recalibrado con tiempos reales.</td></tr>
  </table></details>`;
};

// ---------- Pedidos ----------
VISTAS.pedidos = () => {
  let ps = db.pedidos.slice().sort((a, b) => (b.fecha + (b.hora || '')).localeCompare(a.fecha + (a.hora || '')) || b.num - a.num);
  if (sub.pedidosMes) ps = ps.filter(p => mesDe(p.fecha) === sub.pedidosMes);
  if (sub.pedidosEstado === 'porcobrar') ps = ps.filter(p => !p.pagado && p.estado !== 'cancelado'); else if (sub.pedidosEstado) ps = ps.filter(p => p.estado === sub.pedidosEstado);
  const q = sub.pedidosBuscar.toLowerCase(); if (q) ps = ps.filter(p => (`#${p.num} ${cliente(p.clienteId)?.nombre} ${cliente(p.clienteId)?.telefono} ${ZONA[pZona(p)]?.nombre || ''}`).toLowerCase().includes(q));
  const meses = [...new Set(db.pedidos.map(p => mesDe(p.fecha)))].sort().reverse();
  return encabezado('Pedidos', 'Ventas registradas por canal, estado de pago y entrega.') + `
  <div class="barra"><button class="prim" onclick="formPedido()">Nuevo pedido</button><span class="esp"></span>
    <input id="buscar" placeholder="Buscar cliente, #, zona…" value="${esc(sub.pedidosBuscar)}" oninput="sub.pedidosBuscar=this.value;sub._foco=true;render()">
    <select onchange="sub.pedidosMes=this.value;render()">${opts([['', 'Todos los meses'], ...meses.map(m => [m, nombreMes(m)])], sub.pedidosMes)}</select>
    <select onchange="sub.pedidosEstado=this.value;render()">${opts([['', 'Todos los estados'], ...ESTADOS.map(e => [e, e]), ['porcobrar', 'Por cobrar']], sub.pedidosEstado)}</select></div>
  <div class="card tabla-scroll">${ps.length ? `<table><tr><th>#</th><th>Fecha</th><th>Cliente</th><th>Zona</th><th>Productos</th><th class="r">Total</th><th>Pago</th><th>Estado</th><th>Mensajero</th><th></th></tr>
  ${ps.slice(0, 300).map(p => `<tr><td>${p.num}</td><td>${fechaCorta(p.fecha)} <span class="muted">${p.hora || ''}</span></td><td>${esc(cliente(p.clienteId)?.nombre || '—')}<div class="muted">${esc(p.canal)}</div></td>
    <td>${esc(ZONA[pZona(p)]?.nombre || '—')}</td><td>${p.items.map(i => `${i.cant} × ${esc(prod(i.productoId)?.presentacion || '?')}`).join('<br>')}</td>
    <td class="r">${fmt(pTotal(p))}${+p.descuento ? `<div class="muted">desc. ${fmt(p.descuento)}</div>` : ''}</td>
    <td>${p.estado === 'cancelado' ? '' : p.pagado ? `<span class="chip ok">Pagado</span><div class="muted">${esc(p.metodo)}</div>` : `<button class="mini" onclick="marcarPagado('${p.id}')">Marcar pagado</button><div class="muted">${esc(p.metodo)}</div>`}</td>
    <td>${chipEstado(p.estado)}</td><td>${esc(mensajero(p.mensajeroId)?.nombre || '')}</td>
    <td style="white-space:nowrap"><button class="mini" onclick="formPedido('${p.id}')">Editar</button> ${p.estado !== 'cancelado' ? `<button class="mini" onclick="cancelarPedido('${p.id}')">Cancelar</button>` : ''} <button class="mini peligro" onclick="eliminar('pedidos','${p.id}')">Eliminar</button></td></tr>`).join('')}</table>` : '<div class="vacio">No hay pedidos con estos filtros.</div>'}</div>`;
};

function marcarPagado(id) {
  const p = porId(db.pedidos, id);
  modal(`Registrar pago del pedido #${p.num}`, `<p>Total: <b>${fmt(pTotal(p))}</b></p><div class="campos">
    <div><label>Método</label><select id="mp">${opts(METODOS, p.metodo)}</select></div>
    <div><label>Entró a la cuenta</label><select id="mc">${cuentaOpts(db.config.metodoCuenta[p.metodo] || 'efectivo')}</select></div>
    <div><label>Fecha de pago</label><input type="date" id="mf" value="${hoy()}"></div></div>`, {
    texto: 'Registrar pago', guardar: () => { p.pagado = true; p.metodo = val('mp'); p.cuentaId = val('mc'); p.fechaPago = val('mf'); log('registró pago', `pedido #${p.num} ${fmt(pTotal(p))}`); },
    alAbrir: () => document.getElementById('mp').onchange = e => document.getElementById('mc').value = db.config.metodoCuenta[e.target.value] || 'efectivo',
  });
}
function cancelarPedido(id) {
  const p = porId(db.pedidos, id);
  modal(`Cancelar pedido #${p.num}`, `<label>Motivo</label><select id="mot">${opts(['Cliente desistió', 'No se encontró al cliente', 'Dirección errada', 'Sin inventario', 'Demora en la entrega', 'Pedido duplicado', 'Otro'])}</select>
    <p class="muted">Las unidades vuelven al inventario. Si ya se había cobrado, el pago se marca como no recibido.</p>`, {
    texto: 'Cancelar pedido', guardar: () => { p.estado = 'cancelado'; p.motivoCancelacion = val('mot'); if (p.pagado) { p.pagado = false; } log('canceló pedido', `#${p.num} (${p.motivoCancelacion})`); },
  });
}
function eliminar(col, id) {
  const x = porId(db[col], id); if (!x) return;
  const desc = col === 'pedidos' ? `pedido #${x.num} de ${cliente(x.clienteId)?.nombre || '?'} por ${fmt(pTotal(x))}` : col === 'compras' ? `compra de ${x.proveedor} por ${fmt(totalCompra(x))}` : col === 'gastos' ? `gasto ${x.categoria} ${fmt(x.valor)}` : col;
  if (!confirm(`¿Eliminar ${desc}? Queda registrado en la bitácora.${col === 'pedidos' ? '\n\nSi el pedido no se hizo, es mejor CANCELARLO para conservar el historial.' : ''}`)) return;
  db[col] = db[col].filter(y => y.id !== id);
  log(`eliminó ${col === 'pedidos' ? 'pedido' : col === 'compras' ? 'compra' : col === 'gastos' ? 'gasto' : col}`, desc + (x.pagado ? ' (estaba pagado)' : ''));
  guardar_y_render();
}

let modoItems = 'venta';
const valorDefecto = pid => modoItems === 'venta' ? (prod(pid)?.precio || 0) : Math.round(costoProm(pid));
function recalcular() { modoItems === 'venta' ? totalesPedido() : totalesCompra(); }
function filaItem(i = {}) {
  const pid = i.productoId || db.productos.find(p => p.activo !== false)?.id;
  return `<tr><td><select class="it-p" onchange="precioDefecto(this)">${prodOpts(pid)}</select></td>
    <td style="width:90px"><input class="it-c" type="number" min="1" value="${i.cant || 1}" oninput="recalcular()"></td>
    <td style="width:130px"><input class="it-v" type="number" min="0" value="${i.precio ?? valorDefecto(pid)}" oninput="recalcular()"></td>
    <td class="r it-s" style="width:110px"></td><td style="width:34px"><button class="mini" onclick="this.closest('tr').remove();recalcular()">✕</button></td></tr>`;
}
function precioDefecto(sel) { sel.closest('tr').querySelector('.it-v').value = valorDefecto(sel.value); recalcular(); }
function leerItems(conCosto) {
  return [...document.querySelectorAll('#items tbody tr')].map(tr => {
    const o = { productoId: tr.querySelector('.it-p').value, cant: +tr.querySelector('.it-c').value || 0 };
    o[conCosto ? 'costo' : 'precio'] = +tr.querySelector('.it-v').value || 0; return o;
  }).filter(i => i.cant > 0 && i.productoId);
}
function sugerenciaEnvio(zona) {
  const z = analisisZonas(120).find(x => x.id === zona);
  return z && z.envioProm ? Math.round(z.envioProm / 500) * 500 : null;
}
function totalesPedido() {
  let s = 0; document.querySelectorAll('#items tbody tr').forEach(tr => { const v = (+tr.querySelector('.it-c').value || 0) * (+tr.querySelector('.it-v').value || 0); s += v; tr.querySelector('.it-s').textContent = fmt(v); });
  const t = s - num('pDesc') + num('pDom');
  const env = num('pEnv'), dom = num('pDom');
  const costo = sum(leerItems(), i => i.cant * costoProm(i.productoId));
  const gan = s - num('pDesc') - costo + dom - env;
  document.getElementById('pTotal').innerHTML = `Total a cobrar: ${fmt(t)}<div class="muted" style="font-weight:400">Ganancia estimada del pedido: <b class="${gan < 0 ? 'neg' : ''}">${fmt(gan)}</b>${env > dom ? ` · Atención: el envío cuesta ${fmt(env - dom)} más de lo que cobras` : ''}</div>`;
}
function zonaCliente() {
  const cid = val('pCli'); const nuevo = cid === '__nuevo';
  document.getElementById('nuevoCli').style.display = nuevo ? '' : 'none';
  const z = nuevo ? val('ncZona') : cliente(cid)?.zona;
  const c = cliente(cid);
  document.getElementById('infoCli').innerHTML = c ? `${esc(c.direccion || 'Sin dirección')} · ${esc(ZONA[c.zona]?.nombre || 'sin zona')}${c.lat != null ? ' · ubicación exacta' : ''}` : '';
  const sug = sugerenciaEnvio(z);
  document.getElementById('sugEnv').textContent = sug ? `Costo típico a esta zona: ${fmt(sug)}` : '';
}
function formPedido(id) {
  modoItems = 'venta';
  const p = id ? porId(db.pedidos, id) : null;
  const ahora = new Date(); const hora = String(ahora.getHours()).padStart(2, '0') + ':' + String(ahora.getMinutes()).padStart(2, '0');
  const clis = db.clientes.slice().sort((a, b) => a.nombre.localeCompare(b.nombre));
  const html = `<div class="campos">
    <div style="grid-column:1/-1"><label>Cliente</label><select id="pCli" onchange="zonaCliente()">${opts([['__nuevo', '+ Cliente nuevo'], ...clis.map(c => [c.id, `${c.nombre}${c.telefono ? ' · ' + c.telefono : ''}`])], p ? p.clienteId : (clis.length ? '' : '__nuevo'))}${!p && clis.length ? '<option value="" selected disabled>— Selecciona un cliente —</option>' : ''}</select><div class="muted" id="infoCli"></div></div>
  </div>
  <div id="nuevoCli" class="card" style="margin-top:10px;display:none"><div class="campos">
    <div><label>Nombre</label><input id="ncNom"></div><div><label>Celular (WhatsApp)</label><input id="ncTel"></div>
    <div><label>Localidad / zona</label><select id="ncZona" onchange="zonaCliente()">${zonaOpts()}</select></div>
    <div><label>Dirección</label><input id="ncDir" placeholder="Calle 45 # 13-20 apto 301"></div>
    <div style="grid-column:1/-1"><label>Ubicación exacta (opcional): pega las coordenadas o el enlace de Google Maps</label><input id="ncGeo" placeholder="4.6486, -74.0628"></div>
  </div></div>
  <div class="campos" style="margin-top:10px">
    <div><label>Fecha</label><input type="date" id="pFecha" value="${p ? p.fecha : hoy()}"></div>
    <div><label>Hora del pedido</label><input type="time" id="pHora" value="${p ? p.hora || '' : hora}"></div>
    <div><label>Canal</label><select id="pCanal">${opts(CANALES, p?.canal)}</select></div>
    <div><label>Entregar</label><select id="pFranja">${opts(Object.entries(FRANJAS), p?.franja)}</select></div>
  </div>
  <table class="items" id="items" style="margin-top:12px"><thead><tr><th>Producto</th><th>Cantidad</th><th>Precio c/u</th><th class="r">Subtotal</th><th></th></tr></thead><tbody>${(p ? p.items : [{}]).map(filaItem).join('')}</tbody></table>
  <button class="mini" onclick="document.querySelector('#items tbody').insertAdjacentHTML('beforeend', filaItem());recalcular()">Agregar producto</button>
  <div class="campos" style="margin-top:12px">
    <div><label>Descuento ($)</label><input type="number" id="pDesc" value="${p?.descuento || 0}" oninput="recalcular()"></div>
    <div><label>Domicilio cobrado al cliente</label><input type="number" id="pDom" value="${p?.domicilio ?? 0}" oninput="recalcular()"></div>
    <div><label>Le pagas al mensajero</label><input type="number" id="pEnv" value="${p?.costoEnvio ?? ''}" placeholder="0" oninput="recalcular()"><div class="muted" id="sugEnv"></div></div>
    <div><label>Mensajero</label><select id="pMen" onchange="if(!document.getElementById('pEnv').value){document.getElementById('pEnv').value=(mensajero(this.value)||{}).tarifa||'';totalesPedido()}">${opts([['', 'Sin asignar'], ...db.mensajeros.map(m => [m.id, m.nombre])], p?.mensajeroId)}</select></div>
    <div><label>Forma de pago</label><select id="pMet">${opts(METODOS, p?.metodo)}</select></div>
    <div><label>¿Ya pagó?</label><select id="pPag">${opts([['0', 'No (cobrar al entregar)'], ['1', 'Sí, ya pagó']], p?.pagado ? '1' : '0')}</select></div>
    <div style="grid-column:1/-1"><label>Notas</label><input id="pNota" value="${esc(p?.nota || '')}"></div>
  </div><div class="total-grande" id="pTotal"></div>`;
  modal(p ? `Editar pedido #${p.num}` : 'Nuevo pedido', html, {
    texto: p ? 'Guardar cambios' : 'Crear pedido',
    alAbrir: () => { zonaCliente(); totalesPedido(); },
    guardar: () => {
      let cid = val('pCli');
      if (!cid) { alert('Selecciona un cliente'); return false; }
      if (cid === '__nuevo') {
        if (!val('ncNom').trim()) { alert('Escribe el nombre del cliente'); return false; }
        const g = parseCoords(val('ncGeo'));
        const c = { id: uid(), nombre: val('ncNom').trim(), telefono: val('ncTel').trim(), zona: val('ncZona'), direccion: val('ncDir').trim(), lat: g?.lat ?? null, lng: g?.lng ?? null, creado: hoy() };
        db.clientes.push(c); cid = c.id;
      }
      const items = leerItems(); if (!items.length) { alert('Agrega al menos un producto'); return false; }
      const falta = items.filter(i => { const ya = p ? sum(p.items.filter(x => x.productoId === i.productoId), x => +x.cant) : 0; return stock(i.productoId) + ya < i.cant; });
      if (falta.length && !confirm(`No hay inventario suficiente de ${falta.map(i => nombreProd(prod(i.productoId))).join(', ')} según el sistema. ¿Guardar de todas formas?`)) return false;
      const datos = { clienteId: cid, fecha: val('pFecha') || hoy(), hora: val('pHora'), canal: val('pCanal'), franja: val('pFranja'), items, descuento: num('pDesc'), domicilio: num('pDom'), costoEnvio: num('pEnv'), mensajeroId: val('pMen') || null, metodo: val('pMet'), nota: val('pNota') };
      const pagado = val('pPag') === '1';
      if (p) {
        const antes = pTotal(p); Object.assign(p, datos);
        if (pagado && !p.pagado) { p.fechaPago = hoy(); p.cuentaId = db.config.metodoCuenta[p.metodo]; } p.pagado = pagado;
        log('editó pedido', `#${p.num}` + (antes !== pTotal(p) ? ` (total ${fmt(antes)} → ${fmt(pTotal(p))}${p.estado === 'entregado' ? ', ya estaba entregado' : ''})` : ''));
      } else {
        const n = { id: uid(), num: db.config.siguientePedido++, ...datos, estado: 'pendiente', pagado, fechaPago: pagado ? datos.fecha : null, cuentaId: db.config.metodoCuenta[datos.metodo] };
        db.pedidos.push(n); log('creó pedido', `#${n.num} ${fmt(pTotal(n))}`); toast(`Pedido #${n.num} creado`);
      }
    },
  });
}

// ---------- Despachos y rutas ----------
VISTAS.despachos = () => {
  const pend = db.pedidos.filter(p => p.estado === 'pendiente').sort((a, b) => a.fecha.localeCompare(b.fecha));
  const ruta = db.pedidos.filter(p => p.estado === 'en ruta').sort((a, b) => (a.rutaId || '').localeCompare(b.rutaId || '') || a.orden - b.orden);
  const bod = bodegaCoord(); const cal = calibracion();
  const d30 = sumarDias(hoy(), -29);
  return encabezado('Despachos y rutas', 'Asignación de mensajeros, orden de entrega y hora de salida recomendada.') + `
  ${!bod ? `<div class="aviso crit">Configura la ubicación de la bodega para calcular rutas. <button class="mini" onclick="ir('config')">Ir a Configuración</button></div>` : ''}
  ${!db.mensajeros.length ? `<div class="aviso">Aún no tienes mensajeros registrados. <button class="mini" onclick="formMensajero()">Agregar mensajero</button></div>` : ''}
  <div class="card"><h2>1. Pedidos por despachar (${pend.length})</h2>
  ${pend.length ? `<table><tr><th><input type="checkbox" checked onchange="document.querySelectorAll('.selP').forEach(c=>c.checked=this.checked)"></th><th>#</th><th>Fecha</th><th>Cliente</th><th>Zona / dirección</th><th>Franja</th><th class="r">Cobrar</th><th>Ubicación</th></tr>
    ${pend.map(p => { const c = coordPedido(p); return `<tr><td><input type="checkbox" class="selP" value="${p.id}" checked></td><td>${p.num}</td><td>${fechaCorta(p.fecha)}</td><td>${esc(cliente(p.clienteId)?.nombre || '')}</td><td>${esc(ZONA[pZona(p)]?.nombre || '—')}<div class="muted">${esc(cliente(p.clienteId)?.direccion || '')}</div></td><td>${FRANJAS[p.franja || 'cualquiera']}</td><td class="r">${p.pagado ? '<span class="chip ok">Pagado</span>' : fmt(pTotal(p))}</td><td>${!c ? '<span class="chip crit">Sin zona</span>' : c.aprox ? '<span class="chip warn">Aprox. (zona)</span>' : '<span class="chip ok">Exacta</span>'}</td></tr>`; }).join('')}</table>
    <div class="barra" style="margin-top:12px"><label style="margin:0">Mensajeros que salen:</label>${db.mensajeros.map(m => `<label style="margin:0;color:var(--texto)"><input type="checkbox" class="selM" value="${m.id}" checked> ${esc(m.nombre)}</label>`).join(' ') || '<span class="muted">(1 mensajero genérico)</span>'}
      <label style="margin:0 0 0 12px">Hora de salida:</label><select id="horaSal">${opts([['auto', 'Automática (recomendada)'], ...Array.from({ length: 19 }, (_, i) => { const m = 7 * 60 + i * 30; return [m, hhmm(m)]; })], 'auto')}</select>
      <button class="prim" onclick="calcularRutas()" ${bod ? '' : 'disabled'}>Calcular mejores rutas</button></div>
    <div class="muted">Los pedidos con ubicación "aprox." usan el centro de su localidad. Pega la ubicación exacta del cliente (desde Google Maps) para rutas más precisas.</div>` : '<div class="vacio">No hay pedidos pendientes.</div>'}
  </div>
  <div id="resRutas">${planActual ? htmlPlan(planActual) : ''}</div>
  <div class="card"><h2>2. En ruta (${ruta.length})</h2>${ruta.length ? `<table><tr><th>Mensajero</th><th>Orden</th><th>#</th><th>Cliente</th><th>Dirección</th><th class="r">Cobrar</th><th>Salió</th><th></th></tr>
    ${ruta.map(p => `<tr><td>${esc(mensajero(p.mensajeroId)?.nombre || '—')}</td><td>${(p.orden ?? 0) + 1}</td><td>${p.num}</td><td>${esc(cliente(p.clienteId)?.nombre || '')}</td><td>${esc(cliente(p.clienteId)?.direccion || '')} <span class="muted">${esc(ZONA[pZona(p)]?.nombre || '')}</span></td><td class="r">${p.pagado ? 'Pagado' : fmt(pTotal(p))}</td><td>${p.tSalida ? hhmm(new Date(p.tSalida).getHours() * 60 + new Date(p.tSalida).getMinutes()) : ''}</td>
    <td style="white-space:nowrap"><button class="mini prim" onclick="entregado('${p.id}')">Entregado</button> <button class="mini" onclick="devolver('${p.id}')">Devolver a pendientes</button></td></tr>`).join('')}</table>
    <p class="muted">Marca cada entrega en el momento en que ocurre: el sistema aprende de esos tiempos para estimar mejor el tráfico.</p>` : '<div class="vacio">Nadie está en ruta.</div>'}</div>
  <div class="grid2">
  <div class="card"><h2>3. Liquidación de mensajeros</h2>${db.mensajeros.length ? `<table><tr><th>Mensajero</th><th class="r">Entregas sin pagar</th><th class="r">Le debes</th><th></th></tr>
    ${db.mensajeros.map(m => { const n = db.pedidos.filter(p => p.mensajeroId === m.id && p.estado === 'entregado' && !p.liquidado).length; const d = deudaMensajero(m.id); return `<tr><td>${esc(m.nombre)}</td><td class="r">${n}</td><td class="r">${fmt(d)}</td><td>${d > 0 ? `<button class="mini" onclick="liquidar('${m.id}')">Pagar</button>` : ''}</td></tr>`; }).join('')}</table>` : '<div class="vacio">Sin mensajeros</div>'}</div>
  <div class="card"><h2>Mensajeros (últimos 30 días)</h2><div class="barra"><button class="mini" onclick="formMensajero()">Agregar</button></div>${db.mensajeros.length ? `<table><tr><th>Nombre</th><th class="r">Entregas</th><th class="r">Min. por entrega</th><th class="r">Costo prom.</th><th class="r">Cancelados</th><th></th></tr>
    ${db.mensajeros.map(m => { const ps = db.pedidos.filter(p => p.mensajeroId === m.id && p.fecha >= d30); const ent = ps.filter(p => p.estado === 'entregado'); const t = tiemposMensajero(ent); return `<tr><td>${esc(m.nombre)}<div class="muted">${esc(m.telefono || '')}</div></td><td class="r">${ent.length}</td><td class="r">${t ? fmtN(t, 0) : '—'}</td><td class="r">${fmt(media(ent.map(p => +p.costoEnvio || 0)))}</td><td class="r">${ps.filter(p => p.estado === 'cancelado').length}</td><td><button class="mini" onclick="formMensajero('${m.id}')">Editar</button></td></tr>`; }).join('')}</table>` : ''}
    <p class="muted">Modelo de tráfico: ${cal.muestras ? `calibrado con ${cal.muestras} tramos reales (tus entregas tardan ${pct(cal.global)} de lo que estima el modelo base).` : 'usando el perfil base de Bogotá; se ajustará solo a medida que marques entregas.'}</p></div></div>`;
};
function tiemposMensajero(ent) {
  const porRuta = {}; for (const p of ent) if (p.rutaId && p.tSalida && p.tEntrega) (porRuta[p.rutaId] ||= []).push(p);
  const xs = Object.values(porRuta).map(ps => { const fin = Math.max(...ps.map(p => new Date(p.tEntrega))); return (fin - new Date(ps[0].tSalida)) / 60000 / ps.length; });
  return xs.length ? media(xs) : null;
}
function calcularRutas() {
  const ids = [...document.querySelectorAll('.selP:checked')].map(c => c.value);
  if (!ids.length) { alert('Selecciona al menos un pedido'); return; }
  let mens = [...document.querySelectorAll('.selM:checked')].map(c => c.value);
  if (!db.mensajeros.length) mens = [null]; if (!mens.length) { alert('Selecciona al menos un mensajero'); return; }
  const h = val('horaSal');
  const plan = planificar(ids.map(id => porId(db.pedidos, id)), mens.length, h === 'auto' ? null : +h);
  if (plan.error) { alert(plan.error); return; }
  plan.rutas.forEach((r, i) => { r.mensajeroId = mens[i] || null; r.nombre = mensajero(mens[i])?.nombre || `Ruta ${i + 1}`; });
  planActual = plan; document.getElementById('resRutas').innerHTML = htmlPlan(plan);
  document.getElementById('resRutas').scrollIntoView({ behavior: 'smooth' });
}
function htmlPlan(plan) {
  return `<div class="card"><h2>Rutas recomendadas</h2>
  ${plan.sinUbic.length ? `<div class="aviso">${plan.sinUbic.length} pedido(s) no tienen zona ni ubicación y quedaron por fuera: ${plan.sinUbic.map(p => '#' + p.num).join(', ')}.</div>` : ''}
  <div class="grid2"><div>${gMapaRutas(plan.origen, plan.rutas)}</div><div>
  ${plan.rutas.map((r, k) => {
    const mejores = r.opciones.slice().sort((a, b) => a.costo - b.costo);
    const pico = r.opciones.find(o => o.inicio === 17 * 60) || r.opciones.find(o => o.inicio === 8 * 60);
    return `<div class="card" style="border-left:5px solid ${SERIE[k % SERIE.length]}"><h3 style="margin-top:0">${esc(r.nombre)} · ${r.orden.length} entrega(s)</h3>
    <div><b>Salir a las ${hhmm(r.inicio)}</b> · regreso ~${hhmm(r.sim.fin)} · ${fmtN(r.sim.dist, 1)} km · ${fmtN(r.sim.dur)} min en total</div>
    ${r.opciones.length > 1 ? `<div class="muted">Saliendo a la mejor hora ahorras ~${fmtN(r.ahorroVsPeor)} min frente a la peor. Otras buenas opciones: ${mejores.slice(1, 3).map(o => `${hhmm(o.inicio)} (${fmtN(o.sim.dur)} min)`).join(', ')}${pico ? `. Si sale a las ${hhmm(pico.inicio)} (hora pico) tardaría ~${fmtN(pico.sim.dur)} min.` : ''}</div>` : ''}
    ${r.sim.penal > 0 ? `<div class="aviso">Algunas entregas quedarían fuera de la franja pedida por el cliente.</div>` : ''}
    <ol class="paradas">${r.orden.map((s, i) => `<li><b>${esc(cliente(s.pedido.clienteId)?.nombre || '')}</b> – ${esc(cliente(s.pedido.clienteId)?.direccion || ZONA[pZona(s.pedido)]?.nombre || '')} · llega ~${hhmm(r.sim.etas[i])}${s.pedido.pagado ? '' : ` · <b>cobrar ${fmt(pTotal(s.pedido))}</b>`}${s.aprox ? ' <span class="chip warn">aprox.</span>' : ''}</li>`).join('')}</ol>
    <div class="barra">${urlGoogleMaps(plan.origen, r.orden).map((u, i, a) => `<a class="btn mini" target="_blank" href="${u}">Google Maps${a.length > 1 ? ' (' + (i + 1) + '/' + a.length + ')' : ''} (tráfico en vivo)</a>`).join('')}
    ${r.mensajeroId && mensajero(r.mensajeroId)?.telefono ? `<a class="btn mini" target="_blank" href="${waLink(mensajero(r.mensajeroId).telefono, mensajeRuta(r, plan))}">Enviar ruta al mensajero</a>` : ''}
    <button class="mini prim" onclick="despachar(${k})">Despachar ahora</button></div></div>`;
  }).join('')}</div></div>
  <p class="muted">El tráfico se estima con el perfil de horas pico de Bogotá, ajustado con los tiempos reales de tus entregas. Para ver el tráfico de este momento, abre la ruta en Google Maps: las paradas ya van en el orden óptimo.</p></div>`;
}
function mensajeRuta(r, plan) {
  return `Ruta de hoy – salida ${hhmm(r.inicio)}\n` + r.orden.map((s, i) => { const c = cliente(s.pedido.clienteId); return `${i + 1}. ${c?.nombre || ''} – ${c?.direccion || ''} (${ZONA[pZona(s.pedido)]?.nombre || ''}) ${c?.telefono || ''}\n   ${s.pedido.items.map(it => it.cant + 'x ' + (prod(it.productoId)?.presentacion || '')).join(', ')}${s.pedido.pagado ? ' – YA PAGÓ' : ' – COBRAR ' + fmt(pTotal(s.pedido))}`; }).join('\n') + '\n\nMapa: ' + urlGoogleMaps(plan.origen, r.orden)[0];
}
function despachar(k) {
  const r = planActual.rutas[k]; const rutaId = uid(); const t = new Date().toISOString();
  r.orden.forEach((s, i) => { const p = porId(db.pedidos, s.pedido.id); Object.assign(p, { estado: 'en ruta', rutaId, orden: i, tSalida: t, mensajeroId: r.mensajeroId || p.mensajeroId }); if (!p.costoEnvio && mensajero(r.mensajeroId)?.tarifa) p.costoEnvio = +mensajero(r.mensajeroId).tarifa; });
  log('despachó ruta', `${r.nombre}: ${r.orden.map(s => '#' + s.pedido.num).join(', ')}`);
  planActual.rutas.splice(k, 1); if (!planActual.rutas.length) planActual = null;
  guardar_y_render(); toast('Ruta despachada');
}
function entregado(id) {
  const p = porId(db.pedidos, id);
  if (!p.pagado) {
    modal(`Entrega del pedido #${p.num}`, `<p>¿El cliente pagó <b>${fmt(pTotal(p))}</b>?</p><div class="campos"><div><label>Pagó</label><select id="ePag">${opts([['1', 'Sí'], ['0', 'No, queda debiendo']], '1')}</select></div><div><label>Método</label><select id="eMet">${opts(METODOS, p.metodo)}</select></div></div>`, {
      texto: 'Confirmar entrega', guardar: () => { p.estado = 'entregado'; p.tEntrega = new Date().toISOString(); if (val('ePag') === '1') { p.pagado = true; p.metodo = val('eMet'); p.fechaPago = hoy(); p.cuentaId = db.config.metodoCuenta[p.metodo]; } log('entregó pedido', `#${p.num}${p.pagado ? '' : ' (sin pago)'}`); },
    });
  } else { p.estado = 'entregado'; p.tEntrega = new Date().toISOString(); log('entregó pedido', `#${p.num}`); guardar_y_render(); }
}
function devolver(id) { const p = porId(db.pedidos, id); p.estado = 'pendiente'; delete p.rutaId; delete p.tSalida; log('devolvió a pendientes', `#${p.num}`); guardar_y_render(); }
function liquidar(mid) {
  const m = mensajero(mid), d = deudaMensajero(mid);
  modal(`Pagar a ${esc(m.nombre)}`, `<p>Entregas sin pagar: <b>${fmt(d)}</b></p><div class="campos"><div><label>Pagar desde</label><select id="lc">${cuentaOpts('efectivo')}</select></div><div><label>Fecha</label><input type="date" id="lf" value="${hoy()}"></div></div>`, {
    texto: 'Registrar pago', guardar: () => {
      const ids = db.pedidos.filter(p => p.mensajeroId === mid && p.estado === 'entregado' && !p.liquidado).map(p => { p.liquidado = true; return p.id; });
      db.pagosMensajero.push({ id: uid(), fecha: val('lf'), mensajeroId: mid, valor: d, cuentaId: val('lc'), pedidoIds: ids }); log('pagó mensajero', `${m.nombre} ${fmt(d)}`);
    },
  });
}
function formMensajero(id) {
  const m = id ? mensajero(id) : {};
  modal(id ? 'Editar mensajero' : 'Nuevo mensajero', `<div class="campos"><div><label>Nombre</label><input id="mN" value="${esc(m.nombre || '')}"></div><div><label>Celular</label><input id="mT" value="${esc(m.telefono || '')}"></div><div><label>Tarifa por entrega (por defecto)</label><input type="number" id="mTa" value="${m.tarifa || ''}"></div></div>`, {
    guardar: () => { if (!val('mN').trim()) return false; const d = { nombre: val('mN').trim(), telefono: val('mT'), tarifa: num('mTa') }; if (id) Object.assign(m, d); else db.mensajeros.push({ id: uid(), ...d }); },
  });
}

// ---------- Inventario ----------
VISTAS.inventario = () => {
  const inv = analisisInventario();
  const cls = { 'agotado': 'crit', 'pedir ya': 'warn', 'ok': 'ok', 'exceso': 'opo' };
  return encabezado('Inventario', `Bodega Bogotá · valor a costo ${fmt(valorInventario())}`) + `
  <div class="barra"><button class="prim" onclick="formCompra()">Registrar compra</button><button onclick="formAjuste()">Conteo físico / ajuste</button><button onclick="formProducto()">Nuevo producto</button></div>
  <div class="card tabla-scroll"><table><tr><th>Producto</th><th class="r">Stock</th><th class="r">Venta diaria</th><th class="r">Alcanza para</th><th>Se agota</th><th class="r">Pedir cuando queden</th><th class="r">Compra sugerida</th><th class="r">Costo prom.</th><th class="r">Precio</th><th class="r">Margen</th><th>Estado</th><th></th></tr>
  ${inv.map(i => `<tr><td>${esc(nombreProd(i.p))}</td><td class="r"><b>${fmtN(i.stock)}</b></td><td class="r">${fmtN(i.diaria, 1)}</td><td class="r">${isFinite(i.dias) ? fmtN(i.dias) + ' días' : '—'}</td><td>${i.agota ? fechaCorta(i.agota) : '—'}</td><td class="r">${fmtN(i.puntoPedido)}</td><td class="r">${i.sugerido ? `<b>${fmtN(i.sugerido)}</b>` : '—'}</td>
    <td class="r">${fmt(i.costo)}</td><td class="r">${fmt(i.p.precio)}</td><td class="r ${i.margen < db.config.margenMin / 100 ? 'neg' : ''}">${i.costo ? pct(i.margen) : '—'}</td><td><span class="chip ${cls[i.estado]}">${i.estado}</span></td>
    <td style="white-space:nowrap"><button class="mini" onclick="kardex('${i.p.id}')">Movimientos</button> <button class="mini" onclick="formProducto('${i.p.id}')">Editar</button></td></tr>`).join('')}</table>
  <p class="muted">La compra sugerida cubre ${db.config.cobertura} días de venta + el tiempo de entrega del proveedor (${db.config.leadTime} días) + una reserva de seguridad calculada según qué tan variables son tus ventas. Puedes cambiar estos parámetros en Configuración.</p></div>
  <div class="card"><h2>Ajustes recientes</h2>${db.ajustes.length ? `<table><tr><th>Fecha</th><th>Producto</th><th class="r">Cantidad</th><th>Motivo</th><th>Nota</th></tr>${db.ajustes.slice(-30).reverse().map(a => `<tr><td>${fechaCorta(a.fecha)}</td><td>${esc(nombreProd(prod(a.productoId)))}</td><td class="r ${a.cant < 0 ? 'neg' : ''}">${a.cant > 0 ? '+' : ''}${a.cant}</td><td>${esc(a.motivo)}</td><td>${esc(a.nota || '')}</td></tr>`).join('')}</table>` : '<div class="vacio">Sin ajustes</div>'}</div>`;
};
function kardex(pid) {
  const mov = [];
  for (const c of db.compras) for (const i of c.items) if (i.productoId === pid) mov.push({ f: c.fecha, t: 'Compra · ' + c.proveedor, c: +i.cant });
  for (const a of db.ajustes) if (a.productoId === pid) mov.push({ f: a.fecha, t: 'Ajuste · ' + a.motivo, c: +a.cant });
  for (const p of activos()) for (const i of p.items) if (i.productoId === pid) mov.push({ f: p.fecha, t: `Pedido #${p.num} · ${cliente(p.clienteId)?.nombre || ''}`, c: -i.cant });
  mov.sort((a, b) => a.f.localeCompare(b.f)); let s = 0; mov.forEach(m => m.s = (s += m.c));
  modal('Movimientos · ' + esc(nombreProd(prod(pid))), `<div class="tabla-scroll" style="max-height:60vh;overflow:auto"><table><tr><th>Fecha</th><th>Movimiento</th><th class="r">Cantidad</th><th class="r">Saldo</th></tr>${mov.reverse().map(m => `<tr><td>${fechaCorta(m.f)}</td><td>${esc(m.t)}</td><td class="r ${m.c < 0 ? 'neg' : 'pos'}">${m.c > 0 ? '+' : ''}${m.c}</td><td class="r">${m.s}</td></tr>`).join('')}</table></div>`);
}
function formAjuste() {
  modal('Conteo físico / ajuste de inventario', `<div class="campos"><div><label>Producto</label><select id="aP" onchange="document.getElementById('aSis').textContent=stock(this.value)">${prodOpts()}</select><div class="muted">El sistema dice: <b id="aSis">${stock(db.productos[0]?.id)}</b></div></div>
    <div><label>Unidades contadas físicamente</label><input type="number" id="aC"></div><div><label>Motivo de la diferencia</label><select id="aM">${opts(['Conteo físico', 'Producto dañado', 'Degustación / muestra', 'Faltante sin explicación', 'Devolución de cliente', 'Otro'])}</select></div>
    <div><label>Fecha</label><input type="date" id="aF" value="${hoy()}"></div><div style="grid-column:1/-1"><label>Nota</label><input id="aN"></div></div>`, {
    texto: 'Guardar ajuste', guardar: () => {
      if (val('aC') === '') { alert('Escribe cuántas unidades contaste'); return false; }
      const pid = val('aP'), dif = num('aC') - stock(pid);
      if (!dif) { toast('El conteo coincide con el sistema'); return; }
      db.ajustes.push({ id: uid(), fecha: val('aF'), productoId: pid, cant: dif, motivo: val('aM'), nota: val('aN') });
      log('ajustó inventario', `${nombreProd(prod(pid))} ${dif > 0 ? '+' : ''}${dif} (${val('aM')})`);
    },
  });
}
function formProducto(id) {
  const p = id ? prod(id) : { activo: true };
  modal(id ? 'Editar producto' : 'Nuevo producto', `<div class="campos"><div><label>Nombre</label><input id="prN" value="${esc(p.nombre || 'Café')}"></div><div><label>Presentación</label><input id="prP" value="${esc(p.presentacion || '')}" placeholder="500 g"></div>
    <div><label>Gramos</label><input type="number" id="prG" value="${p.gramos || ''}"></div><div><label>Precio de venta</label><input type="number" id="prV" value="${p.precio || ''}"></div>
    <div><label>Costo de referencia (si aún no hay compras)</label><input type="number" id="prC" value="${p.costo || ''}"></div><div><label>Stock mínimo</label><input type="number" id="prS" value="${p.stockMin ?? 10}"></div>
    <div><label>Activo</label><select id="prA">${opts([['1', 'Sí'], ['0', 'No (ya no se vende)']], p.activo === false ? '0' : '1')}</select></div></div>`, {
    guardar: () => {
      const d = { nombre: val('prN'), presentacion: val('prP'), gramos: num('prG'), precio: num('prV'), costo: num('prC'), stockMin: num('prS'), activo: val('prA') === '1' };
      if (id) { if (p.precio !== d.precio) log('cambió precio', `${nombreProd(p)} ${fmt(p.precio)} → ${fmt(d.precio)}`); Object.assign(p, d); } else db.productos.push({ id: uid(), ...d });
    },
  });
}

// ---------- Compras ----------
VISTAS.compras = () => {
  const cs = db.compras.slice().sort((a, b) => b.fecha.localeCompare(a.fecha));
  const mk = mesDe(hoy());
  return encabezado('Compras', 'Compras de producto terminado al proveedor. Pago de contado.') + `
  <div class="kpis">${kpi('Compras del mes', fmt(sum(cs.filter(c => mesDe(c.fecha) === mk), totalCompra)))}${kpi('Proveedores', [...new Set(cs.map(c => c.proveedor))].length)}</div>
  <div class="barra"><button class="prim" onclick="formCompra()">Registrar compra</button></div>
  <div class="card tabla-scroll">${cs.length ? `<table><tr><th>Fecha</th><th>Proveedor</th><th>Productos</th><th class="r">Total</th><th>Pagado desde</th><th>Nota</th><th></th></tr>${cs.map(c => `<tr><td>${fechaCorta(c.fecha)}</td><td>${esc(c.proveedor)}</td><td>${c.items.map(i => `${i.cant} × ${esc(prod(i.productoId)?.presentacion || '?')} a ${fmt(i.costo)}`).join('<br>')}</td><td class="r">${fmt(totalCompra(c))}</td><td>${esc(porId(db.cuentas, c.cuentaId)?.nombre || '')}</td><td>${esc(c.nota || '')}</td><td><button class="mini peligro" onclick="eliminar('compras','${c.id}')">Eliminar</button></td></tr>`).join('')}</table>` : '<div class="vacio">Aún no hay compras registradas.</div>'}</div>`;
};
function formCompra() {
  modoItems = 'compra';
  const provs = [...new Set(db.compras.map(c => c.proveedor))];
  const sugeridos = analisisInventario().filter(i => i.sugerido > 0);
  const filas = (sugeridos.length ? sugeridos.map(i => ({ productoId: i.p.id, cant: i.sugerido, costo: Math.round(i.costo) })) : [{ productoId: db.productos[0]?.id, cant: 1, costo: Math.round(costoProm(db.productos[0]?.id)) }]);
  modal('Registrar compra', `<div class="campos"><div><label>Proveedor</label><input id="cP" list="provs" value="${esc(provs[0] || '')}"><datalist id="provs">${provs.map(p => `<option value="${esc(p)}">`).join('')}</datalist></div>
    <div><label>Fecha</label><input type="date" id="cF" value="${hoy()}"></div><div><label>Pagado desde</label><select id="cC">${cuentaOpts('banco')}</select></div></div>
    ${sugeridos.length ? '<div class="aviso info" style="margin-top:10px">Cantidades prellenadas con la compra sugerida por el sistema. Ajústalas si quieres.</div>' : ''}
    <table class="items" id="items" style="margin-top:12px"><thead><tr><th>Producto</th><th>Cantidad</th><th>Costo c/u</th><th class="r">Subtotal</th><th></th></tr></thead><tbody>${filas.map(f => filaItem({ productoId: f.productoId, cant: f.cant, precio: f.costo })).join('')}</tbody></table>
    <button class="mini" onclick="document.querySelector('#items tbody').insertAdjacentHTML('beforeend', filaItem());recalcular()">Agregar producto</button>
    <div class="campos" style="margin-top:10px"><div style="grid-column:1/-1"><label>Nota / factura</label><input id="cN"></div></div><div class="total-grande" id="cTotal"></div>`, {
    texto: 'Guardar compra',
    alAbrir: () => totalesCompra(),
    guardar: () => {
      const items = leerItems(true); if (!items.length || !val('cP').trim()) { alert('Falta el proveedor o los productos'); return false; }
      const alzas = items.filter(i => { const c = costoProm(i.productoId); return c && i.costo > c * 1.05; });
      const c = { id: uid(), fecha: val('cF'), proveedor: val('cP').trim(), cuentaId: val('cC'), items, nota: val('cN') };
      db.compras.push(c); items.forEach(i => { const p = prod(i.productoId); if (p) p.costo = i.costo; });
      log('registró compra', `${c.proveedor} ${fmt(totalCompra(c))}`);
      if (alzas.length) setTimeout(() => alert(`Atención: el costo subió en ${alzas.map(i => `${nombreProd(prod(i.productoId))} (${fmt(costoProm(i.productoId))} → ${fmt(i.costo)})`).join(', ')}. Revisa si debes ajustar el precio de venta.`), 50);
    },
  });
}
function totalesCompra() {
  let s = 0; document.querySelectorAll('#items tbody tr').forEach(tr => { const v = (+tr.querySelector('.it-c').value || 0) * (+tr.querySelector('.it-v').value || 0); s += v; tr.querySelector('.it-s').textContent = fmt(v); });
  const el = document.getElementById('cTotal'); if (el) el.textContent = 'Total: ' + fmt(s);
}

// ---------- Gastos ----------
VISTAS.gastos = () => {
  const mk = sub.gastosMes || mesDe(hoy());
  const gs = db.gastos.filter(g => mesDe(g.fecha) === mk).sort((a, b) => b.fecha.localeCompare(a.fecha));
  const meses = [...new Set([mesDe(hoy()), ...db.gastos.map(g => mesDe(g.fecha))])].sort().reverse();
  const r = resumenMes(mk); const cats = Object.entries(r.porCat).sort((a, b) => b[1] - a[1]);
  return encabezado('Gastos', 'Gastos operativos por categoría.') + `
  <div class="barra"><button class="prim" onclick="formGasto()">Registrar gasto</button><span class="esp"></span><select onchange="sub.gastosMes=this.value;render()">${opts(meses.map(m => [m, nombreMes(m)]), mk)}</select></div>
  <div class="grid2"><div class="card tabla-scroll"><h2>Gastos de ${nombreMes(mk)}: ${fmt(r.gastos)}</h2>${gs.length ? `<table><tr><th>Fecha</th><th>Categoría</th><th>Descripción</th><th class="r">Valor</th><th>Cuenta</th><th></th></tr>${gs.map(g => `<tr><td>${fechaCorta(g.fecha)}</td><td>${esc(g.categoria)}${g.recurrente ? ' <span class="chip">fijo</span>' : ''}</td><td>${esc(g.descripcion || '')}${g.canal ? ` <span class="muted">(${esc(g.canal)})</span>` : ''}</td><td class="r">${fmt(g.valor)}</td><td>${esc(porId(db.cuentas, g.cuentaId)?.nombre || '')}</td><td style="white-space:nowrap"><button class="mini" onclick="formGasto('${g.id}')">Editar</button> <button class="mini peligro" onclick="eliminar('gastos','${g.id}')">Eliminar</button></td></tr>`).join('')}</table>` : '<div class="vacio">Sin gastos este mes</div>'}</div>
  <div class="card"><h2>Por categoría</h2>${cats.length ? gBarras({ etiquetas: cats.map(c => c[0].split(' ')[0]), series: [{ nombre: 'Gasto', color: SERIE[1], valores: cats.map(c => c[1]) }] }) + `<table style="margin-top:8px">${cats.map(([c, v]) => `<tr><td>${esc(c)}</td><td class="r">${fmt(v)}</td><td class="r muted">${pct(v / r.gastos)}</td></tr>`).join('')}</table>` : '<div class="vacio">—</div>'}</div></div>`;
};
function formGasto(id) {
  const g = id ? porId(db.gastos, id) : {};
  modal(id ? 'Editar gasto' : 'Registrar gasto', `<div class="campos"><div><label>Fecha</label><input type="date" id="gF" value="${g.fecha || hoy()}"></div><div><label>Categoría</label><select id="gC" onchange="document.getElementById('gCanalW').style.display=this.value==='Publicidad'?'':'none'">${opts(db.config.categorias, g.categoria)}</select></div>
    <div><label>Valor</label><input type="number" id="gV" value="${g.valor || ''}"></div><div><label>Pagado desde</label><select id="gCu">${cuentaOpts(g.cuentaId || 'efectivo')}</select></div>
    <div style="grid-column:1/-1"><label>Descripción</label><input id="gD" value="${esc(g.descripcion || '')}" placeholder="Ej. Arriendo bodega diciembre"></div>
    <div id="gCanalW" style="display:${g.categoria === 'Publicidad' ? '' : 'none'}"><label>¿En qué canal?</label><select id="gCanal">${opts([['', 'General'], ...CANALES.map(c => [c, c])], g.canal)}</select></div>
    <div><label style="color:var(--texto);margin-top:20px"><input type="checkbox" id="gR" ${g.recurrente ? 'checked' : ''}> Es un gasto fijo que se repite cada mes</label></div></div>`, {
    alAbrir: () => document.getElementById('gC').dispatchEvent(new Event('change')),
    guardar: () => {
      if (!num('gV')) { alert('Escribe el valor'); return false; }
      const d = { fecha: val('gF'), categoria: val('gC'), valor: num('gV'), cuentaId: val('gCu'), descripcion: val('gD'), canal: val('gC') === 'Publicidad' ? val('gCanal') : '', recurrente: chk('gR') };
      if (id) { if (+g.valor !== d.valor) log('editó gasto', `${g.categoria} ${fmt(g.valor)} → ${fmt(d.valor)}`); Object.assign(g, d); } else { db.gastos.push({ id: uid(), ...d }); log('registró gasto', `${d.categoria} ${fmt(d.valor)}`); }
    },
  });
}

// ---------- Caja ----------
VISTAS.caja = () => {
  const f = flujos().slice().reverse().slice(0, 150);
  return encabezado('Caja y bancos', 'Saldos por cuenta, movimientos y arqueos.') + `
  <div class="kpis">${db.cuentas.map(c => kpi(esc(c.nombre), fmt(saldoCuenta(c.id)), '', saldoCuenta(c.id) < 0 ? 'neg' : '')).join('')}${kpi('Total', fmt(saldoTotal()))}</div>
  <div class="barra"><button class="prim" onclick="formArqueo()">Arqueo de caja</button><button onclick="formMov('aporte')">Aporte de capital</button><button onclick="formMov('retiro')">Retiro de socios</button><button onclick="formMov('transferencia')">Transferir entre cuentas</button></div>
  <div class="grid2"><div class="card tabla-scroll"><h2>Movimientos recientes</h2>${f.length ? `<table><tr><th>Fecha</th><th>Tipo</th><th>Detalle</th><th>Cuenta</th><th class="r">Valor</th></tr>${f.map(x => `<tr><td>${fechaCorta(x.fecha)}</td><td>${x.tipo}</td><td>${esc(x.detalle)}</td><td>${esc(porId(db.cuentas, x.cuentaId)?.nombre || '')}</td><td class="r ${x.valor < 0 ? 'neg' : 'pos'}">${fmt(x.valor)}</td></tr>`).join('')}</table>` : '<div class="vacio">Sin movimientos</div>'}</div>
  <div class="card"><h2>Arqueos</h2>${db.arqueos.length ? `<table><tr><th>Fecha</th><th>Cuenta</th><th class="r">Sistema</th><th class="r">Contado</th><th class="r">Diferencia</th></tr>${db.arqueos.slice().reverse().map(a => `<tr><td>${fechaCorta(a.fecha)}</td><td>${esc(porId(db.cuentas, a.cuentaId)?.nombre || '')}</td><td class="r">${fmt(a.esperado)}</td><td class="r">${fmt(a.contado)}</td><td class="r ${a.diferencia < 0 ? 'neg' : a.diferencia > 0 ? 'pos' : ''}">${fmt(a.diferencia)}</td></tr>`).join('')}</table>` : '<div class="vacio">Aún no has hecho arqueos.</div>'}</div></div>`;
};
function formArqueo() {
  modal('Arqueo de caja', `<div class="campos"><div><label>Cuenta</label><select id="qC" onchange="document.getElementById('qE').textContent=fmt(saldoCuenta(this.value))">${cuentaOpts('efectivo')}</select><div class="muted">Según el sistema debería haber <b id="qE">${fmt(saldoCuenta('efectivo'))}</b></div></div>
    <div><label>Dinero contado / saldo real del banco</label><input type="number" id="qV"></div><div><label>Nota</label><input id="qN"></div>
    <div><label style="color:var(--texto);margin-top:20px"><input type="checkbox" id="qA" checked> Ajustar el saldo del sistema al valor contado</label></div></div>`, {
    texto: 'Registrar arqueo', guardar: () => {
      if (val('qV') === '') { alert('Escribe el valor contado'); return false; }
      const c = val('qC'), e = saldoCuenta(c), v = num('qV'), dif = v - e;
      db.arqueos.push({ id: uid(), fecha: hoy(), cuentaId: c, esperado: e, contado: v, diferencia: dif, nota: val('qN') });
      if (dif && chk('qA')) db.movimientos.push({ id: uid(), fecha: hoy(), tipo: 'ajuste', cuentaId: c, valor: dif, nota: 'Diferencia de arqueo' });
      log('arqueo', `${porId(db.cuentas, c).nombre}: sistema ${fmt(e)}, contado ${fmt(v)}, diferencia ${fmt(dif)}`);
      setTimeout(() => alert(dif === 0 ? 'La caja cuadra.' : dif < 0 ? `Faltan ${fmt(-dif)}. Quedará registrado como alerta.` : `Sobran ${fmt(dif)}. Puede ser una venta o pago sin registrar.`), 50);
    },
  });
}
function formMov(tipo) {
  const t = { aporte: 'Aporte de capital', retiro: 'Retiro de socios', transferencia: 'Transferir entre cuentas' }[tipo];
  modal(t, `<div class="campos"><div><label>${tipo === 'transferencia' ? 'Desde' : 'Cuenta'}</label><select id="mvC">${cuentaOpts()}</select></div>${tipo === 'transferencia' ? `<div><label>Hacia</label><select id="mvD">${cuentaOpts('banco')}</select></div>` : ''}
    <div><label>Valor</label><input type="number" id="mvV"></div><div><label>Fecha</label><input type="date" id="mvF" value="${hoy()}"></div><div style="grid-column:1/-1"><label>Nota</label><input id="mvN"></div></div>`, {
    guardar: () => { if (!num('mvV')) return false; db.movimientos.push({ id: uid(), tipo, fecha: val('mvF'), cuentaId: val('mvC'), cuentaDestinoId: val('mvD') || null, valor: num('mvV'), nota: val('mvN') }); log(t, fmt(num('mvV'))); },
  });
}

// ---------- Clientes ----------
VISTAS.clientes = () => {
  let cl = analisisClientes().sort((a, b) => b.total - a.total);
  const estados = ['le toca', 'en riesgo', 'activo', 'nuevo', 'perdido', 'sin compras'];
  const conteo = Object.fromEntries(estados.map(e => [e, cl.filter(x => x.estado === e).length]));
  if (sub.clientesEstado) cl = cl.filter(x => x.estado === sub.clientesEstado);
  const cls = { 'le toca': 'opo', 'en riesgo': 'warn', 'perdido': 'crit', 'activo': 'ok', 'nuevo': '', 'sin compras': '' };
  const msg = x => x.estado === 'le toca' ? `¡Hola ${x.c.nombre.split(' ')[0]}! ☕ ¿Ya se te está acabando el café? Te lo llevamos hoy mismo. ¿Te mandamos lo mismo de siempre?` : x.estado === 'en riesgo' || x.estado === 'perdido' ? `¡Hola ${x.c.nombre.split(' ')[0]}! Te extrañamos ☕ Tenemos un detalle especial para tu próximo pedido. ¿Te lo enviamos?` : `¡Hola ${x.c.nombre.split(' ')[0]}! ☕`;
  return encabezado('Clientes', 'Frecuencia de compra, próxima compra estimada y riesgo de abandono.') + `
  <div class="barra"><button class="prim" onclick="formCliente()">Nuevo cliente</button><span class="esp"></span><button class="${!sub.clientesEstado ? 'prim' : ''}" onclick="sub.clientesEstado='';render()">Todos</button>${estados.map(e => `<button class="${sub.clientesEstado === e ? 'prim' : ''}" onclick="sub.clientesEstado='${e}';render()">${e} (${conteo[e]})</button>`).join('')}</div>
  <div class="card tabla-scroll">${cl.length ? `<table><tr><th>Cliente</th><th>Zona</th><th class="r">Pedidos</th><th class="r">Total comprado</th><th>Última compra</th><th class="r">Compra cada</th><th>Próxima compra</th><th>Estado</th><th></th></tr>
  ${cl.map(x => `<tr><td>${esc(x.c.nombre)}<div class="muted">${esc(x.c.telefono || '')}</div></td><td>${esc(ZONA[x.c.zona]?.nombre || '—')}${x.c.lat != null ? ' <span class="muted">(exacta)</span>' : ''}</td><td class="r">${x.pedidos}</td><td class="r">${fmt(x.total)}</td><td>${x.ultima ? `${fechaCorta(x.ultima)} <span class="muted">(hace ${x.desde} d)</span>` : '—'}</td><td class="r">${x.intervalo ? fmtN(x.intervalo) + ' días' : '—'}</td><td>${x.proxima ? fechaCorta(x.proxima) : '—'}</td><td><span class="chip ${cls[x.estado]}">${x.estado}</span></td>
    <td style="white-space:nowrap">${x.c.telefono ? `<a class="btn mini" target="_blank" href="${waLink(x.c.telefono, msg(x))}">WhatsApp</a>` : ''} <button class="mini" onclick="formCliente('${x.c.id}')">Editar</button></td></tr>`).join('')}</table>` : '<div class="vacio">Sin clientes</div>'}</div>`;
};
function formCliente(id) {
  const c = id ? cliente(id) : {};
  modal(id ? 'Editar cliente' : 'Nuevo cliente', `<div class="campos"><div><label>Nombre</label><input id="clN" value="${esc(c.nombre || '')}"></div><div><label>Celular (WhatsApp)</label><input id="clT" value="${esc(c.telefono || '')}"></div>
    <div><label>Localidad / zona</label><select id="clZ">${zonaOpts(c.zona)}</select></div><div><label>Dirección</label><input id="clD" value="${esc(c.direccion || '')}"></div>
    <div style="grid-column:1/-1"><label>Ubicación exacta: en Google Maps mantén presionado el punto, copia las coordenadas y pégalas aquí</label><input id="clG" value="${c.lat != null ? c.lat + ', ' + c.lng : ''}" placeholder="4.6486, -74.0628"></div>
    <div style="grid-column:1/-1"><label>Notas (portería, horario, preferencias)</label><input id="clO" value="${esc(c.nota || '')}"></div></div>`, {
    guardar: () => {
      if (!val('clN').trim()) return false; const g = parseCoords(val('clG'));
      if (val('clG').trim() && !g) { alert('No entendí las coordenadas. Deben verse así: 4.6486, -74.0628'); return false; }
      const d = { nombre: val('clN').trim(), telefono: val('clT'), zona: val('clZ'), direccion: val('clD'), lat: g?.lat ?? null, lng: g?.lng ?? null, nota: val('clO') };
      if (id) Object.assign(c, d); else db.clientes.push({ id: uid(), creado: hoy(), ...d });
    },
  });
}

// ---------- Análisis ----------
VISTAS.analisis = () => {
  const tabs = [['pronostico', 'Pronóstico de ventas'], ['zonas', 'Zonas'], ['tiempo', 'Días y horas'], ['caja', 'Caja proyectada']];
  return encabezado('Pronósticos y zonas', 'Pronóstico de ventas, análisis por zona, días y horas, y caja proyectada.') + `
  <div class="tabs">${tabs.map(([id, n]) => `<a class="${sub.analisis === id ? 'activo' : ''}" onclick="sub.analisis='${id}';render()">${n}</a>`).join('')}</div>` + ANALISIS[sub.analisis]();
};
const ANALISIS = {
  pronostico() {
    const pr = pronostico(); if (!pr.ok) return `<div class="card vacio">El pronóstico necesita al menos 2 semanas de ventas y 10 pedidos (hay ${pr.pedidos || 0} pedidos en ${pr.n || 0} días).</div>`;
    const real = [], N = 12;
    for (let i = N - 1; i >= 0; i--) { const fin = sumarDias(hoy(), -7 * i), ini = sumarDias(fin, -6); if (fin < sumarDias(hoy(), -pr.n)) continue; real.push({ et: fechaCorta(ini), v: sum(activos().filter(p => p.fecha >= ini && p.fecha <= fin), pNeto) }); }
    const pron = []; for (let w = 0; w < 8; w++) { const sl = pr.diario.slice(w * 7, w * 7 + 7); pron.push({ et: fechaCorta(sl[0].f), v: sum(sl, x => x.v), lo: sum(sl, x => x.lo), hi: sum(sl, x => x.hi) }); }
    const inv = analisisInventario();
    return `<div class="kpis">${kpi(`Cierre de ${nombreMes(pr.mesActual.mk)}`, fmt(pr.mesActual.proyectado), `Rango ${corto(pr.mesActual.lo)} – ${corto(pr.mesActual.hi)} · llevas ${fmt(pr.mesActual.real)}`)}
      ${kpi(nombreMes(pr.mesSiguiente.mk), fmt(pr.mesSiguiente.proyectado), `Rango ${corto(pr.mesSiguiente.lo)} – ${corto(pr.mesSiguiente.hi)}`)}
      ${kpi('Tendencia semanal', (pr.crecimientoSemanal >= 0 ? '+' : '') + pct(pr.crecimientoSemanal), pr.crecimientoSemanal >= 0 ? 'Ventas creciendo' : 'Ventas bajando', pr.crecimientoSemanal < 0 ? 'neg' : 'pos')}
      ${kpi('Confianza del modelo', pr.confianza, `${pr.semanas} semanas de datos` + (pr.confianza === 'baja' ? ' · necesita 4+' : ''))}</div>
    <div class="card"><h2>Ventas semanales: reales y pronosticadas</h2>${gPronostico(real, pron)}</div>
    <div class="grid2"><div class="card"><h2>Unidades que vas a vender (próximos 30 días)</h2><table><tr><th>Producto</th><th class="r">Unidades</th><th class="r">Stock hoy</th><th class="r">Te faltarían</th></tr>${inv.map(i => { const u = i.diaria * 30; return `<tr><td>${esc(nombreProd(i.p))}</td><td class="r">${fmtN(u)}</td><td class="r">${fmtN(i.stock)}</td><td class="r ${u > i.stock ? 'neg' : ''}">${u > i.stock ? fmtN(u - i.stock) : '—'}</td></tr>`; }).join('')}</table></div>
    <div class="card"><h2>Efecto del día de la semana</h2>${gBarras({ etiquetas: [1, 2, 3, 4, 5, 6, 0].map(d => DIAS[d].slice(0, 3)), series: [{ nombre: 'Factor', color: SERIE[0], valores: [1, 2, 3, 4, 5, 6, 0].map(d => pr.factores[d] * 100) }], formato: v => fmtN(v) + '% de un día promedio', ejeY: v => fmtN(v) + '%', alto: 180 })}<p class="muted">100% = un día promedio. Por encima de 100% ese día se vende más de lo normal.</p></div></div>`;
  },
  zonas() {
    const zs = analisisZonas(90);
    if (!zs.length) return '<div class="card vacio">Asigna la zona a tus clientes para ver este análisis.</div>';
    return `<div class="grid2"><div class="card"><h2>Mapa de ventas (90 días)</h2>${gMapaZonas(zs, bodegaCoord())}</div>
    <div class="card"><h2>Recomendaciones por zona</h2>${listaRecs(recomendaciones().filter(r => r.area === 'Zonas'))}</div></div>
    <div class="card tabla-scroll"><h2>Detalle por zona</h2><table><tr><th>Zona</th><th class="r">Ventas</th><th class="r">% del total</th><th class="r">Pedidos</th><th class="r">Clientes</th><th class="r">Ticket prom.</th><th class="r">Domicilio cobrado</th><th class="r">Envío pagado</th><th class="r">Ganancia por pedido</th><th class="r">Crec. 30 días</th></tr>
    ${zs.map(z => `<tr><td>${esc(z.nombre)}</td><td class="r">${fmt(z.ventas)}</td><td class="r">${pct(z.share)}</td><td class="r">${z.pedidos}</td><td class="r">${z.clientes}</td><td class="r">${fmt(z.ticket)}</td><td class="r">${fmt(z.domProm)}</td><td class="r">${fmt(z.envioProm)}</td><td class="r ${z.gananciaPedido < 3000 ? 'neg' : ''}">${fmt(z.gananciaPedido)}</td><td class="r ${z.crecimiento < 0 ? 'neg' : 'pos'}">${isFinite(z.crecimiento) ? (z.crecimiento >= 0 ? '+' : '') + pct(z.crecimiento) : 'nueva'}</td></tr>`).join('')}</table>
    <p class="muted">Ganancia por pedido = margen del café + domicilio cobrado − lo que pagas al mensajero.</p></div>`;
  },
  tiempo() {
    const t = analisisTiempo(120); if (!t.total) return '<div class="card vacio">Aún no hay pedidos.</div>';
    const ord = [1, 2, 3, 4, 5, 6, 0];
    return `<div class="grid2"><div class="card"><h2>Venta promedio por día de la semana</h2>${gBarras({ etiquetas: ord.map(d => DIAS[d].slice(0, 3)), series: [{ nombre: 'Venta promedio', color: SERIE[0], valores: ord.map(d => t.dia[d].prom) }] })}
      <table style="margin-top:8px"><tr><th>Día</th><th class="r">Venta promedio</th><th class="r">Pedidos promedio</th></tr>${ord.map(d => `<tr><td>${DIAS[d]}</td><td class="r">${fmt(t.dia[d].prom)}</td><td class="r">${fmtN(t.dia[d].promPedidos, 1)}</td></tr>`).join('')}</table></div>
    <div class="card"><h2>¿A qué hora llegan los pedidos?</h2>${gCalor(t.matriz)}<p class="muted">Usa esto para saber cuándo publicar en Instagram/WhatsApp, cuándo tener a alguien respondiendo y cuándo programar salidas de mensajeros.</p>
    ${listaRecs(recomendaciones().filter(r => r.area === 'Días'))}</div></div>`;
  },
  caja() {
    const pc = proyeccionCaja(60), pe = puntoEquilibrio();
    return `<div class="kpis">${kpi('Dinero hoy (menos lo que debes a mensajeros)', fmt(pc.inicial))}${kpi('Punto más bajo en 60 días', fmt(pc.minimo.v), fechaCorta(pc.minimo.f), pc.minimo.v < 0 ? 'neg' : '')}${kpi('Gastos fijos al mes', fmt(pc.gastoFijoMes), pc.recurrentes.length + ' gasto(s) marcados como fijos')}${kpi('Punto de equilibrio', isFinite(pe.unidades) ? fmtN(pe.unidades) + ' bolsas/mes' : '—', isFinite(pe.unidades) ? `≈ ${fmtN(pe.porDia, 1)} por día · ganas ${fmt(pe.contribucion)} por bolsa` : 'Faltan datos de costo')}</div>
    ${pc.negativo ? `<div class="aviso crit">Con el ritmo actual, la caja se volvería negativa hacia el <b>${fechaCorta(pc.negativo)}</b>.</div>` : ''}
    <div class="card"><h2>Caja proyectada (60 días)</h2>${gLinea(pc.serie.map(p => ({ et: fechaCorta(p.f), v: p.v })))}
    <p class="muted">Supone que las ventas siguen el pronóstico, que repones el café que vendes (costo ${pct(pc.ratioCosto)} de la venta), que cobras la cartera pendiente en 3 días y que pagas tus gastos fijos el mismo día de cada mes. Marca tus gastos fijos al registrarlos para que la proyección sea precisa.</p></div>`;
  },
};

// ---------- Contabilidad ----------
VISTAS.contabilidad = () => {
  const anios = [...new Set([hoy().slice(0, 4), ...db.pedidos.map(p => p.fecha.slice(0, 4)), ...db.gastos.map(g => g.fecha.slice(0, 4))])].sort().reverse();
  const a = sub.anio || anios[0];
  const primerMov = [...db.pedidos.map(p => p.fecha), ...db.gastos.map(g => g.fecha), ...db.compras.map(c => c.fecha)].filter(f => f.startsWith(a)).sort()[0];
  const meses = Array.from({ length: 12 }, (_, i) => `${a}-${String(i + 1).padStart(2, '0')}`).filter(m => m <= mesDe(hoy()) && (!primerMov || m >= mesDe(primerMov)));
  const R = meses.map(resumenMes), T = resumen(`${a}-01-01`, `${a}-12-31`);
  const cats = db.config.categorias.filter(c => R.some(r => r.porCat[c]));
  const fila = (n, f, cls = '', fm = fmt) => `<tr class="${cls}"><td style="min-width:210px">${n}</td>${R.map(r => `<td class="r">${fm(f(r))}</td>`).join('')}<td class="r"><b>${fm(f(T))}</b></td></tr>`;
  const activosCaja = saldoTotal(), invV = valorInventario(), cxc = sum(porCobrar(), pTotal), deudaM = sum(db.mensajeros, m => deudaMensajero(m.id));
  const aportes = sum(db.movimientos.filter(m => m.tipo === 'aporte'), m => +m.valor) + sum(db.cuentas, c => +c.saldoInicial || 0), retiros = sum(db.movimientos.filter(m => m.tipo === 'retiro'), m => +m.valor);
  const patrimonio = activosCaja + invV + cxc - deudaM;
  return encabezado('Contabilidad', 'Estado de resultados y balance para control interno. Exportable a CSV para el contador.') + `
  <div class="barra"><select onchange="sub.anio=this.value;render()">${opts(anios, a)}</select><button onclick="exportarCSV('resultados')">Estado de resultados (CSV)</button><button onclick="exportarCSV('pedidos')">Pedidos (CSV)</button><button onclick="exportarCSV('gastos')">Gastos (CSV)</button></div>
  <div class="card tabla-scroll"><h2>Estado de resultados ${a}</h2><table><tr><th></th>${meses.map(m => `<th class="r">${nombreMes(m)}</th>`).join('')}<th class="r">Total</th></tr>
    ${fila('Ventas de café (después de descuentos)', r => r.ventas)}${fila('Ingresos por domicilios', r => r.domIng)}${fila('<b>Total ingresos</b>', r => r.ingresos)}
    ${fila('(−) Costo del café vendido', r => -r.costo)}${fila('<b>Utilidad bruta</b>', r => r.bruta + r.domIng)}${fila('Margen bruto del café', r => r.margenBruto, '', pct)}
    ${fila('(−) Pago a mensajeros', r => -r.envios)}${cats.map(c => fila('(−) ' + esc(c), r => -(r.porCat[c] || 0))).join('')}
    ${fila('<b>Utilidad neta</b>', r => r.neta)}${fila('Margen neto', r => r.margenNeto, '', pct)}</table></div>
  <div class="grid2"><div class="card"><h2>Ingresos vs. costos y gastos</h2>${gBarras({ etiquetas: meses.map(nombreMes), series: [{ nombre: 'Ingresos', color: SERIE[0], valores: R.map(r => r.ingresos) }, { nombre: 'Costos y gastos', color: SERIE[1], valores: R.map(r => r.costo + r.envios + r.gastos) }] })}</div>
  <div class="card"><h2>Balance a hoy</h2><table>
    <tr><th colspan="2">Lo que tienes (activos)</th></tr>${db.cuentas.map(c => `<tr><td>${esc(c.nombre)}</td><td class="r">${fmt(saldoCuenta(c.id))}</td></tr>`).join('')}
    <tr><td>Inventario de café (a costo)</td><td class="r">${fmt(invV)}</td></tr><tr><td>Cuentas por cobrar</td><td class="r">${fmt(cxc)}</td></tr><tr><td><b>Total activos</b></td><td class="r"><b>${fmt(activosCaja + invV + cxc)}</b></td></tr>
    <tr><th colspan="2">Lo que debes (pasivos)</th></tr><tr><td>Mensajeros por pagar</td><td class="r">${fmt(deudaM)}</td></tr>
    <tr><th colspan="2">Patrimonio</th></tr><tr><td>Aportes de los socios (incl. saldos iniciales)</td><td class="r">${fmt(aportes)}</td></tr><tr><td>Retiros de los socios</td><td class="r">${fmt(-retiros)}</td></tr><tr><td>Utilidades acumuladas</td><td class="r">${fmt(patrimonio - aportes + retiros)}</td></tr><tr><td><b>Total patrimonio</b></td><td class="r"><b>${fmt(patrimonio)}</b></td></tr></table></div></div>`;
};
function descargar(nombre, contenido, tipo) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([contenido], { type: tipo })); a.download = nombre; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); }
function exportarCSV(que) {
  const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`; let filas;
  if (que === 'pedidos') filas = [['Número', 'Fecha', 'Hora', 'Cliente', 'Teléfono', 'Zona', 'Canal', 'Productos', 'Subtotal', 'Descuento', 'Domicilio', 'Total', 'Costo mercancía', 'Pago mensajero', 'Método', 'Pagado', 'Estado', 'Mensajero'], ...db.pedidos.map(p => [p.num, p.fecha, p.hora, cliente(p.clienteId)?.nombre, cliente(p.clienteId)?.telefono, ZONA[pZona(p)]?.nombre, p.canal, p.items.map(i => `${i.cant}x ${nombreProd(prod(i.productoId))}`).join(' + '), pSubtotal(p), p.descuento, p.domicilio, pTotal(p), Math.round(pCosto(p)), p.costoEnvio, p.metodo, p.pagado ? 'Sí' : 'No', p.estado, mensajero(p.mensajeroId)?.nombre])];
  if (que === 'gastos') filas = [['Fecha', 'Categoría', 'Descripción', 'Valor', 'Cuenta', 'Fijo'], ...db.gastos.map(g => [g.fecha, g.categoria, g.descripcion, g.valor, porId(db.cuentas, g.cuentaId)?.nombre, g.recurrente ? 'Sí' : 'No'])];
  if (que === 'resultados') { const ms = [...new Set(db.pedidos.map(p => mesDe(p.fecha)).concat(db.gastos.map(g => mesDe(g.fecha))))].sort(); filas = [['Mes', 'Ventas', 'Domicilios', 'Costo mercancía', 'Utilidad bruta', 'Pago mensajeros', 'Gastos', 'Utilidad neta'], ...ms.map(m => { const r = resumenMes(m); return [m, r.ventas, r.domIng, Math.round(r.costo), Math.round(r.bruta), r.envios, r.gastos, Math.round(r.neta)]; })]; }
  descargar(`${que}-${hoy()}.csv`, '\ufeff' + filas.map(f => f.map(q).join(';')).join('\n'), 'text/csv');
}

// ---------- Configuración ----------
VISTAS.config = () => {
  const b = db.config.bodega;
  return encabezado('Configuración', 'Empresa, bodega, parámetros de cálculo y respaldos.') + `
  <div class="grid2"><div class="card"><h2>Empresa y bodega</h2><div class="campos"><div style="grid-column:1/-1"><label>Razón social / nombre comercial</label><input id="cfE" value="${esc(db.config.empresa)}"></div>
    <div><label>Localidad de la bodega</label><select id="cfZ">${zonaOpts(b.zona)}</select></div><div><label>Dirección</label><input id="cfD" value="${esc(b.direccion || '')}"></div>
    <div style="grid-column:1/-1"><label>Coordenadas de la bodega (Google Maps)</label><input id="cfG" value="${b.lat != null ? b.lat + ', ' + b.lng : ''}" placeholder="4.6486, -74.0628"></div></div>
    <h3>Parámetros de cálculo</h3><div class="campos">
    <div><label>Margen mínimo aceptable (%)</label><input type="number" id="cfM" value="${db.config.margenMin}"></div><div><label>Tiempo de entrega del proveedor (días)</label><input type="number" id="cfL" value="${db.config.leadTime}"></div>
    <div><label>Cobertura de cada compra (días)</label><input type="number" id="cfC" value="${db.config.cobertura}"></div><div><label>Tiempo por entrega (min)</label><input type="number" id="cfP" value="${db.config.minutosParada}"></div>
    <div><label>Vehículo de reparto</label><select id="cfV">${opts([['1', 'Moto'], ['0.75', 'Carro'], ['0.6', 'Bicicleta']], String(db.config.factorVehiculo))}</select></div></div>
    <div class="barra" style="margin-top:12px"><button class="prim" onclick="guardarConfig()">Guardar</button></div></div>
  <div class="card"><h2>Cuentas</h2><table><tr><th>Cuenta</th><th class="r">Saldo inicial</th></tr>${db.cuentas.map(c => `<tr><td><input class="cuN" data-id="${c.id}" value="${esc(c.nombre)}"></td><td class="r"><input type="number" class="cuS" data-id="${c.id}" value="${c.saldoInicial || 0}" style="width:140px"></td></tr>`).join('')}</table>
    <div class="barra" style="margin-top:8px"><button onclick="guardarCuentas()">Guardar cuentas</button><button onclick="db.cuentas.push({id:uid(),nombre:'Nueva cuenta',saldoInicial:0});guardar_y_render()">Agregar cuenta</button></div>
    <h3>Categorías de gasto</h3><textarea id="cfCat" rows="4" style="width:100%">${esc(db.config.categorias.join(', '))}</textarea><div class="barra" style="margin-top:6px"><button onclick="db.config.categorias=val('cfCat').split(',').map(s=>s.trim()).filter(Boolean);guardar_y_render();toast('Categorías guardadas')">Guardar categorías</button></div></div></div>
  <div class="grid2"><div class="card"><h2>Base de datos y respaldos</h2><div id="estadoServidor" class="muted">Consultando…</div>
    <p>Además del respaldo automático, guarde una copia fuera del computador (iCloud, Google Drive o memoria USB) al menos una vez al mes.</p>
    <div class="barra"><button class="prim" onclick="respaldar('db')">Descargar base de datos (.db)</button><button onclick="respaldar('json')">Exportar (.json)</button><button onclick="api('POST','/api/abrir-carpeta')">Abrir carpeta de respaldos</button>
    <label class="btn" style="margin:0">Restaurar desde .json<input type="file" accept=".json" style="display:none" onchange="restaurar(this.files[0])"></label></div>
    <h3>Demostración</h3><p class="muted">Carga 5 meses de datos ficticios para conocer el sistema. Reemplaza los datos actuales (se respaldan antes).</p>
    <div class="barra"><button onclick="cargarDemo()">Cargar demostración</button><button class="peligro" onclick="borrarTodo()">Borrar todos los datos</button></div></div>
  <div class="card"><div class="card-tit"><h2>Bitácora</h2><button class="mini" onclick="verAuditoria()">Auditoría técnica</button></div><div style="max-height:360px;overflow:auto"><table>${db.bitacora.slice(-100).reverse().map(x => `<tr><td class="muted" style="white-space:nowrap">${new Date(x.t).toLocaleString('es-CO', { dateStyle: 'short', timeStyle: 'short' })}</td><td>${esc(x.accion)}</td><td>${esc(x.detalle)}</td></tr>`).join('') || '<tr><td class="vacio">Sin registros</td></tr>'}</table></div></div></div>`;
};
function guardarConfig() {
  const g = parseCoords(val('cfG'));
  if (val('cfG').trim() && !g) { alert('No entendí las coordenadas. Deben verse así: 4.6486, -74.0628'); return; }
  Object.assign(db.config, { empresa: val('cfE') || 'Mi Café', margenMin: num('cfM'), leadTime: num('cfL') || 5, cobertura: num('cfC') || 15, minutosParada: num('cfP') || 7, factorVehiculo: +val('cfV') || 1 });
  Object.assign(db.config.bodega, { zona: val('cfZ'), direccion: val('cfD'), lat: g?.lat ?? null, lng: g?.lng ?? null });
  guardar_y_render(); toast('Configuración guardada');
}
function guardarCuentas() {
  document.querySelectorAll('.cuN').forEach(i => { const c = porId(db.cuentas, i.dataset.id); c.nombre = i.value; });
  document.querySelectorAll('.cuS').forEach(i => { const c = porId(db.cuentas, i.dataset.id); if (+c.saldoInicial !== +i.value) log('cambió saldo inicial', `${c.nombre}: ${fmt(c.saldoInicial)} → ${fmt(+i.value)}`); c.saldoInicial = +i.value || 0; });
  guardar_y_render(); toast('Cuentas guardadas');
}
function respaldar(formato) { db.config.ultimoRespaldo = new Date().toISOString(); guardar().then(() => { location.href = '/api/respaldo.' + formato; render(); }); }
function restaurar(file) {
  if (!file) return; const r = new FileReader();
  r.onload = async () => {
    let d; try { d = JSON.parse(r.result); if (!d.version || !d.pedidos) throw 0; } catch (e) { alert('El archivo no es un respaldo válido (.json de esta app).'); return; }
    if (!confirm('Esto reemplaza todos los datos actuales por los del respaldo. Antes se guarda una copia automática. ¿Continuar?')) return;
    try { await reemplazarTodo(d, 'restaurar ' + file.name); planActual = null; render(); toast('Respaldo restaurado'); } catch (e) { alert('No se pudo restaurar: ' + e.message); }
  };
  r.readAsText(file);
}
async function borrarTodo() {
  if (!confirm('¿Borrar TODOS los datos? Antes se guarda una copia automática en la carpeta de respaldos.')) return;
  if (prompt('Escribe BORRAR para confirmar') !== 'BORRAR') return;
  await reemplazarTodo(nuevoDB(), 'borrar-todo'); planActual = null; render(); toast('Datos borrados');
}
async function cargarDemo() {
  if ((db.pedidos.length || db.compras.length) && !db.config.demo && !confirm('Tienes datos reales. La demostración los reemplaza (antes se guarda una copia automática). ¿Continuar?')) return;
  const d = generarDemo(); await reemplazarTodo(d, 'demo'); planActual = null; render(); toast('Datos de demostración cargados');
}
async function verEstadoServidor() {
  const el = document.getElementById('estadoServidor'); if (!el) return;
  try {
    const e = await api('GET', '/api/estado');
    el.innerHTML = `<table class="kv"><tr><td>Base de datos</td><td><code>${esc(e.archivo)}</code></td></tr>
      <tr><td>Respaldos automáticos</td><td>Uno al día al abrir la app, se conservan 30 días</td></tr>
      <tr><td>Último respaldo</td><td>${e.respaldos[0] ? new Date(e.respaldos[0].fecha).toLocaleString('es-CO') + ' · ' + esc(e.respaldos[0].nombre) : 'ninguno'}</td></tr></table>`;
  } catch (err) { el.textContent = 'No se pudo consultar el servidor.'; }
}
async function verAuditoria() {
  const cs = await api('GET', '/api/cambios');
  const resumen = c => { try { const o = JSON.parse(c.despues || c.antes || '{}'); return o.num ? `#${o.num}` : o.nombre || o.categoria || o.proveedor || o.tipo || ''; } catch { return ''; } };
  modal('Auditoría de cambios en la base de datos', `<p class="muted">Registro técnico de cada creación, modificación y eliminación, con el valor anterior. No se puede editar ni borrar desde la app.</p>
    <div class="tabla-scroll" style="max-height:60vh;overflow:auto"><table><tr><th>Fecha</th><th>Operación</th><th>Colección</th><th>Registro</th></tr>${cs.map(c => `<tr><td class="muted" style="white-space:nowrap">${new Date(c.t).toLocaleString('es-CO', { dateStyle: 'short', timeStyle: 'medium' })}</td><td>${esc(c.operacion)}</td><td>${esc(c.coleccion)}</td><td>${esc(resumen(c))}</td></tr>`).join('')}</table></div>`);
}

// ---------- arranque ----------
cargar().then(render).catch(e => {
  document.getElementById('main').innerHTML = `<div class="card" style="max-width:640px"><h1>No hay conexión con el servidor</h1>
  <p>La app necesita que el servidor local esté corriendo. Ciérrala y ábrela de nuevo con <b>Iniciar Café.command</b> (doble clic). Deja abierta la ventana de Terminal mientras la uses.</p><p class="muted">${esc(e.message)}</p></div>`;
});
