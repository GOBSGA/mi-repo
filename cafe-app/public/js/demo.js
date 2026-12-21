// Genera ~5 meses de datos inventados para explorar el sistema.
// Incluye a propósito algunas "fugas" para que el asesor las detecte.
function generarDemo() {
  let seed = 20261221; const rnd = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const elegir = (pares) => { const tot = sum(pares, p => p[1]); let r = rnd() * tot; for (const [v, w] of pares) { if ((r -= w) <= 0) return v; } return pares[0][0]; };
  const d = nuevoDB();
  d.config.demo = true; d.config.empresa = 'Café Demo';
  d.config.bodega = { zona: 'teusaquillo', lat: 4.6372, lng: -74.0835, direccion: 'Bodega Teusaquillo (demo)' };
  d.productos[0].costo = 17500; d.productos[1].costo = 9800;
  d.mensajeros = [{ id: 'm1', nombre: 'Carlos (demo)', telefono: '3000000001', tarifa: 8000 }, { id: 'm2', nombre: 'Andrés (demo)', telefono: '3000000002', tarifa: 8000 }];
  const DIAS_SIM = 150, inicio = sumarDias(hoy(), -DIAS_SIM);
  d.movimientos.push({ id: uid(), tipo: 'aporte', fecha: inicio, cuentaId: 'banco', valor: 12000000, nota: 'Capital inicial (demo)' });

  const pesosZona = [['chapinero', 18], ['usaquen', 15], ['suba', 14], ['teusaquillo', 12], ['engativa', 10], ['kennedy', 7], ['barriosunidos', 8], ['fontibon', 6], ['chia', 3], ['bosa', 3], ['puentearanda', 2], ['santafe', 2]];
  const nombres = ['Laura', 'Andrés', 'Camila', 'Juan', 'Valentina', 'Santiago', 'Daniela', 'Felipe', 'Mariana', 'Sebastián', 'Natalia', 'Alejandro', 'Paula', 'Nicolás', 'Carolina', 'David', 'Sofía', 'Mateo', 'Juliana', 'Diego'];
  const apellidos = ['Gómez', 'Rodríguez', 'Martínez', 'López', 'García', 'Pérez', 'Sánchez', 'Ramírez', 'Torres', 'Díaz', 'Moreno', 'Rojas', 'Vargas', 'Castro'];
  const clientes = [];
  for (let k = 0; k < 320; k++) {
    const zona = elegir(pesosZona), z = ZONA[zona];
    const exacta = rnd() < 0.7;
    const c = { id: 'c' + k, nombre: `${nombres[k % nombres.length]} ${apellidos[Math.floor(rnd() * apellidos.length)]}`, telefono: '30' + String(10000000 + Math.floor(rnd() * 89999999)), zona, direccion: `Calle ${Math.floor(20 + rnd() * 140)} # ${Math.floor(5 + rnd() * 90)}-${Math.floor(10 + rnd() * 80)}`, lat: exacta ? +(z.lat + (rnd() - 0.5) * 0.02).toFixed(5) : null, lng: exacta ? +(z.lng + (rnd() - 0.5) * 0.02).toFixed(5) : null, creado: inicio };
    clientes.push({ c, alta: Math.floor(Math.pow(rnd(), 0.7) * DIAS_SIM), intervalo: 9 + Math.floor(rnd() * 24), activo: true });
  }
  d.clientes = clientes.map(x => x.c);
  const lejos = new Set(['suba', 'kennedy', 'bosa', 'chia', 'fontibon', 'engativa']);
  const pedidos = []; let num = 1;
  const factorDia = [0.5, 0.9, 0.9, 1.0, 1.1, 1.5, 1.3];
  for (const cl of clientes) {
    let dia = cl.alta;
    while (dia < DIAS_SIM && cl.activo) {
      let f = sumarDias(inicio, dia);
      if (rnd() > factorDia[parseF(f).getDay()] / 1.5) { dia += 1; f = sumarDias(inicio, dia); if (dia >= DIAS_SIM) break; }
      const tipo = elegir([['500', 55], ['250', 20], ['2x250', 10], ['2x500', 15]]);
      const items = tipo === '500' ? [{ productoId: 'p500', cant: 1, precio: 29900 }] : tipo === '250' ? [{ productoId: 'p250', cant: 1, precio: 16600 }] : tipo === '2x250' ? [{ productoId: 'p250', cant: 2, precio: 16600 }] : [{ productoId: 'p500', cant: 2, precio: 29900 }];
      const h = elegir([[8, 4], [9, 7], [10, 8], [11, 6], [12, 4], [13, 3], [14, 3], [15, 3], [16, 3], [17, 4], [18, 6], [19, 8], [20, 7], [21, 4]]);
      const metodo = elegir([['Nequi', 45], ['Contraentrega', 32], ['Transferencia', 18], ['Daviplata', 5]]);
      const lj = lejos.has(cl.c.zona);
      const p = { id: uid() + num, num: num++, clienteId: cl.c.id, fecha: f, hora: String(h).padStart(2, '0') + ':' + String(Math.floor(rnd() * 60)).padStart(2, '0'), canal: elegir([['WhatsApp', 55], ['Instagram', 35], ['Referido', 10]]), franja: elegir([['cualquiera', 70], ['manana', 15], ['tarde', 15]]), items, descuento: rnd() < 0.12 ? 3000 : 0, domicilio: 5000, costoEnvio: lj ? 12000 : 7000, mensajeroId: null, metodo, nota: '', estado: rnd() < 0.04 ? 'cancelado' : 'entregado', pagado: true, fechaPago: f, cuentaId: d.config.metodoCuenta[metodo] };
      if (p.estado === 'cancelado') { p.pagado = false; p.motivoCancelacion = elegir([['No se encontró al cliente', 1], ['Cliente desistió', 1]]); }
      pedidos.push(p);
      dia += Math.max(4, Math.round(cl.intervalo * (0.75 + rnd() * 0.5)));
      if (rnd() < 0.07) cl.activo = false;
    }
  }
  pedidos.sort((a, b) => (a.fecha + a.hora).localeCompare(b.fecha + b.hora)); pedidos.forEach((p, i) => p.num = i + 1);
  // Hoy: los pedidos de hoy quedan pendientes para planear rutas
  const H = hoy();
  const deHoy = pedidos.filter(p => p.fecha === H);
  const candidatos = clientes.filter(c => c.c.lat != null).map(c => c.c);
  while (deHoy.length < 6) { const c = candidatos[Math.floor(rnd() * candidatos.length)]; const p = { id: uid() + 'h' + deHoy.length, num: pedidos.length + 1, clienteId: c.id, fecha: H, hora: '0' + (8 + deHoy.length % 2) + ':15', canal: 'WhatsApp', franja: deHoy.length === 1 ? 'manana' : 'cualquiera', items: [{ productoId: 'p500', cant: 1, precio: 29900 }], descuento: 0, domicilio: 5000, costoEnvio: lejos.has(c.zona) ? 12000 : 7000, metodo: 'Contraentrega', estado: 'pendiente', pagado: false, cuentaId: 'efectivo', nota: '' }; pedidos.push(p); deHoy.push(p); }
  for (const p of deHoy) if (p.estado !== 'cancelado') { p.estado = 'pendiente'; if (p.metodo === 'Contraentrega') { p.pagado = false; p.fechaPago = null; } }
  // Cartera: algunos pedidos entregados que nunca se cobraron
  pedidos.filter(p => p.estado === 'entregado' && difDias(p.fecha, H) >= 6 && difDias(p.fecha, H) <= 20 && p.metodo === 'Contraentrega').slice(0, 3).forEach(p => { p.pagado = false; p.fechaPago = null; });
  // Rutas históricas con tiempos reales (un poco más lentos que el modelo)
  const bod = d.config.bodega; const porDia = {};
  for (const p of pedidos) if (p.estado === 'entregado') (porDia[p.fecha] ||= []).push(p);
  for (const [f, ps] of Object.entries(porDia)) {
    const grupos = { m1: ps.filter(p => (d.clientes.find(c => c.id === p.clienteId).lng) > -74.085), m2: ps.filter(p => (d.clientes.find(c => c.id === p.clienteId).lng) <= -74.085) };
    for (const [mid, g] of Object.entries(grupos)) {
      if (!g.length) continue;
      const rutaId = uid() + f + mid; let pos = bod; const ini = parseF(f); ini.setHours(rnd() < 0.5 ? 10 : 14, 30);
      let t = ini.getTime();
      g.sort((a, b) => { const ca = d.clientes.find(c => c.id === a.clienteId), cb = d.clientes.find(c => c.id === b.clienteId); return km(bod, ZONA[ca.zona]) - km(bod, ZONA[cb.zona]); });
      g.forEach((p, i) => {
        const c = d.clientes.find(x => x.id === p.clienteId), dest = c.lat != null ? c : ZONA[c.zona];
        const dt = new Date(t); const h = dt.getHours();
        const mins = km(pos, dest) / PERFIL_VELOCIDAD[h] * 60 + 3;
        t += mins * (1.15 + rnd() * 0.3) * 60000;
        Object.assign(p, { mensajeroId: mid, rutaId, orden: i, tSalida: new Date(ini).toISOString(), tEntrega: new Date(t).toISOString(), liquidado: difDias(f, H) > 6 });
        t += 7 * 60000; pos = dest;
      });
    }
  }
  d.pedidos = pedidos; d.config.siguientePedido = pedidos.length + 1;
  // Pagos semanales a mensajeros
  for (let s = 7; s <= DIAS_SIM; s += 7) {
    const f = sumarDias(inicio, s);
    for (const m of d.mensajeros) { const v = sum(pedidos.filter(p => p.mensajeroId === m.id && p.liquidado && p.fecha < f && p.fecha >= sumarDias(f, -7)), p => p.costoEnvio); if (v) d.pagosMensajero.push({ id: uid(), fecha: f, mensajeroId: m.id, valor: v, cuentaId: 'efectivo', pedidoIds: [] }); }
  }
  // Compras cada ~12 días según lo que se va a vender
  const unidades = (pid, a, b) => sum(pedidos.filter(p => p.estado !== 'cancelado' && p.fecha >= a && p.fecha < b), p => sum(p.items.filter(i => i.productoId === pid), i => i.cant));
  const vendidas = (pid, b) => unidades(pid, '0000-00-00', b);
  const comprado = { p500: 0, p250: 0 };
  for (let dia = 0; dia < DIAS_SIM; dia += 12) {
    const f = sumarDias(inicio, dia), hasta = sumarDias(f, 14), sube = difDias(f, H) < 30, ultima = dia + 12 >= DIAS_SIM;
    const pedir = (pid, colchon) => { const st = comprado[pid] - vendidas(pid, f); const q = Math.max(0, Math.ceil(unidades(pid, f, hasta) + colchon - st)); comprado[pid] += q; return q; };
    d.compras.push({ id: uid() + dia, fecha: f, proveedor: 'Tostadora La Montaña (demo)', cuentaId: 'banco', nota: '', items: [
      { productoId: 'p500', cant: pedir('p500', ultima ? 40 : 15), costo: sube ? 18200 : 17500 },
      { productoId: 'p250', cant: pedir('p250', ultima ? 6 : 10), costo: 9800 }] });
  }
  db = d; _memo.clear();
  d.ajustes.push({ id: uid(), fecha: sumarDias(H, -18), productoId: 'p500', cant: -3, motivo: 'Faltante sin explicación', nota: 'Conteo físico (demo)' });
  d.ajustes.push({ id: uid(), fecha: sumarDias(H, -40), productoId: 'p250', cant: -2, motivo: 'Degustación / muestra', nota: 'Feria (demo)' });
  // Gastos
  for (const mk of mesesAtras(6)) {
    const g = (dia, categoria, descripcion, valor, recurrente, cuentaId = 'banco', canal = '') => { const f = `${mk}-${String(Math.min(dia, +finMes(mk).slice(8))).padStart(2, '0')}`; if (f >= inicio && f <= H) d.gastos.push({ id: uid(), fecha: f, categoria, descripcion, valor, recurrente, cuentaId, canal }); };
    if (`${mk}-01` > inicio) d.movimientos.push({ id: uid(), tipo: 'transferencia', fecha: `${mk}-01`, cuentaId: 'nequi', cuentaDestinoId: 'banco', valor: 3200000, nota: 'Traslado mensual (demo)' });
    g(5, 'Arriendo', 'Arriendo bodega', 1200000, true); g(28, 'Nómina', 'Auxiliar de despachos', 1500000, true); g(10, 'Internet y teléfono', 'Plan internet + celular', 95000, true);
    g(15, 'Servicios públicos', 'Luz y agua', 110000 + Math.round(rnd() * 30000), false);
    g(3, 'Publicidad', 'Pauta Instagram', mk === mesDe(H) ? 950000 : 350000 + Math.round(rnd() * 100000), false, 'nequi', 'Instagram');
    g(20, 'Empaques', 'Bolsas de entrega y stickers', 60000 + Math.round(rnd() * 40000), false, 'efectivo');
  }
  const gl = d.gastos.find(x => x.categoria === 'Servicios públicos' && mesDe(x.fecha) === mesDe(sumarDias(H, -20)));
  if (gl) d.gastos.push({ ...gl, id: uid(), fecha: sumarDias(gl.fecha, 2) });
  d.arqueos.push({ id: uid(), fecha: sumarDias(H, -12), cuentaId: 'efectivo', esperado: 640000, contado: 595000, diferencia: -45000, nota: 'demo' });
  d.movimientos.push({ id: uid(), fecha: sumarDias(H, -12), tipo: 'ajuste', cuentaId: 'efectivo', valor: -45000, nota: 'Diferencia de arqueo' });
  d.config.ultimoRespaldo = null;
  d.bitacora.push({ t: new Date().toISOString(), accion: 'cargó datos de demostración', detalle: '' });
  return d;
}
