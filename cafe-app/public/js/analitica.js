// Modelos de análisis: pronóstico de ventas, zonas, días y horas, clientes,
// inventario, caja proyectada y detección de fugas de dinero.

// ---------- Pronóstico de ventas ----------
// Suavizamiento exponencial de Holt (nivel + tendencia) sobre ventas semanales
// desestacionalizadas, más un factor por día de la semana.
function pronostico(horizonte = 62) {
  return memo('pron' + horizonte, () => {
    const ps = activos(); if (!ps.length) return { ok: false };
    const inicio = ps.reduce((m, p) => p.fecha < m ? p.fecha : m, hoy()), fin = hoy();
    const n = difDias(inicio, fin) + 1;
    // Sin al menos 2 semanas y 10 pedidos no hay base para proyectar.
    if (n < 14 || ps.length < 10) return { ok: false, insuficiente: true, n, pedidos: ps.length };
    const porDia = {}; for (const p of ps) if (p.fecha <= fin) porDia[p.fecha] = (porDia[p.fecha] || 0) + pNeto(p);
    const serie = []; for (let i = 0; i < n; i++) { const f = sumarDias(inicio, i); serie.push({ f, v: porDia[f] || 0, dow: parseF(f).getDay() }); }
    const prom = media(serie.map(s => s.v)) || 1;
    let factores = [1, 1, 1, 1, 1, 1, 1];
    if (n >= 14) {
      const w = Math.min(1, n / 56); // con pocas semanas, el factor se acerca a 1
      factores = factores.map((_, d) => { const xs = serie.filter(s => s.dow === d).map(s => s.v); return xs.length ? 1 + (media(xs) / prom - 1) * w : 1; });
      const mf = media(factores); factores = factores.map(f => f / mf);
    }
    const semanas = Math.floor(n / 7);
    let L, T = 0, sigma;
    if (semanas >= 3) {
      const ult = serie.slice(n - semanas * 7);
      const sem = []; for (let i = 0; i < semanas; i++) sem.push(sum(ult.slice(i * 7, i * 7 + 7), s => s.v / (factores[s.dow] || 1)));
      const a = 0.5, b = 0.2; L = sem[0]; T = (sem[Math.min(2, sem.length - 1)] - sem[0]) / Math.min(2, sem.length - 1); const err = [];
      for (let i = 1; i < sem.length; i++) { const prev = L + T; err.push(sem[i] - prev); const nL = a * sem[i] + (1 - a) * prev; T = b * (nL - L) + (1 - b) * T; L = nL; }
      sigma = desv(err) || L * 0.25;
      T = Math.max(T, -L / 12); // no proyectar una caída a cero en pocas semanas
    } else {
      L = media(serie.map(s => s.v / (factores[s.dow] || 1))) * 7; sigma = L * 0.4;
    }
    const diario = [];
    for (let d = 1; d <= horizonte; d++) {
      const f = sumarDias(fin, d), dow = parseF(f).getDay();
      const sem = Math.max(0, L + T * d / 7), v = sem / 7 * factores[dow];
      const banda = 1.28 * sigma / 7 * Math.sqrt(1 + d / 7) * factores[dow];
      diario.push({ f, v, lo: Math.max(0, v - banda), hi: v + banda });
    }
    const confianza = semanas >= 12 ? 'alta' : semanas >= 4 ? 'media' : 'baja';
    const mk = mesDe(fin), mkSig = mesesAtras(1, sumarDias(finMes(mk), 1))[0];
    const realMes = resumenMes(mk).ventas;
    const restoMes = sum(diario.filter(x => mesDe(x.f) === mk), x => x.v);
    const sig = diario.filter(x => mesDe(x.f) === mkSig);
    return {
      ok: true, n, semanas, factores, diario, confianza, L, T, crecimientoSemanal: L ? T / L : 0,
      mesActual: { mk, real: realMes, proyectado: realMes + restoMes, lo: realMes + sum(diario.filter(x => mesDe(x.f) === mk), x => x.lo), hi: realMes + sum(diario.filter(x => mesDe(x.f) === mk), x => x.hi) },
      mesSiguiente: { mk: mkSig, proyectado: sum(sig, x => x.v), lo: sum(sig, x => x.lo), hi: sum(sig, x => x.hi) },
      prox30: sum(diario.slice(0, 30), x => x.v),
    };
  });
}

// ---------- Zonas ----------
function analisisZonas(dias = 90) { return memo('zonas' + dias, () => _analisisZonas(dias)); }
function _analisisZonas(dias) {
  const desde = sumarDias(hoy(), -dias + 1), corte = sumarDias(hoy(), -29), corteAnt = sumarDias(hoy(), -59);
  const z = {}, minimo = desde < corteAnt ? desde : corteAnt;
  for (const p of activos()) {
    if (p.fecha < minimo || p.fecha > hoy()) continue;
    const id = pZona(p) || 'sin';
    const r = z[id] ||= { id, nombre: ZONA[id]?.nombre || 'Sin zona', pedidos: 0, ventas: 0, bruta: 0, dom: 0, envio: 0, clientes: new Set(), u30: 0, a30: 0 };
    if (p.fecha >= corte) r.u30 += pNeto(p); else if (p.fecha >= corteAnt) r.a30 += pNeto(p);
    if (p.fecha < desde) continue;
    r.pedidos++; r.ventas += pNeto(p); r.bruta += pNeto(p) - pCosto(p); r.dom += +p.domicilio || 0; r.envio += +p.costoEnvio || 0; r.clientes.add(p.clienteId);
  }
  const total = sum(Object.values(z), r => r.ventas) || 1;
  return Object.values(z).filter(r => r.pedidos).map(r => ({
    ...r, clientes: r.clientes.size, share: r.ventas / total, ticket: r.ventas / r.pedidos,
    gananciaPedido: (r.bruta + r.dom - r.envio) / r.pedidos, envioProm: r.envio / r.pedidos, domProm: r.dom / r.pedidos,
    crecimiento: r.a30 ? r.u30 / r.a30 - 1 : (r.u30 ? Infinity : 0),
  })).sort((a, b) => b.ventas - a.ventas);
}

// ---------- Días y horas ----------
function analisisTiempo(dias = 120) {
  const desde = sumarDias(hoy(), -dias + 1);
  const ps = activos().filter(p => p.fecha >= desde);
  const ocurrencias = [0, 0, 0, 0, 0, 0, 0];
  const primera = ps.reduce((m, p) => p.fecha < m ? p.fecha : m, hoy());
  for (let f = primera; f <= hoy(); f = sumarDias(f, 1)) ocurrencias[parseF(f).getDay()]++;
  const dia = DIAS.map((nombre, d) => ({ d, nombre, ventas: 0, pedidos: 0 }));
  const matriz = Array.from({ length: 7 }, () => Array(24).fill(0));
  const horas = Array(24).fill(0);
  for (const p of ps) {
    const d = parseF(p.fecha).getDay(); dia[d].ventas += pNeto(p); dia[d].pedidos++;
    const h = p.hora ? +p.hora.slice(0, 2) : null; if (h != null) { matriz[d][h]++; horas[h]++; }
  }
  for (const x of dia) { x.prom = ocurrencias[x.d] ? x.ventas / ocurrencias[x.d] : 0; x.promPedidos = ocurrencias[x.d] ? x.pedidos / ocurrencias[x.d] : 0; }
  return { dia, matriz, horas, total: ps.length };
}

// ---------- Clientes (recompra y riesgo de pérdida) ----------
function analisisClientes() {
  return memo('cli', () => {
    const porCli = {};
    for (const p of activos()) (porCli[p.clienteId] ||= []).push(p);
    return db.clientes.map(c => {
      const ps = (porCli[c.id] || []).sort((a, b) => a.fecha < b.fecha ? -1 : 1);
      const fechas = [...new Set(ps.map(p => p.fecha))];
      const inter = []; for (let i = 1; i < fechas.length; i++) inter.push(difDias(fechas[i - 1], fechas[i]));
      const ultima = fechas[fechas.length - 1] || null;
      const intervalo = inter.length ? mediana(inter) : null;
      const desde = ultima ? difDias(ultima, hoy()) : null;
      const proxima = ultima && intervalo ? sumarDias(ultima, Math.round(intervalo)) : null;
      let estado = 'sin compras';
      if (ultima) {
        if (!intervalo) estado = desde > 45 ? 'en riesgo' : 'nuevo';
        else if (desde > Math.max(3 * intervalo, 90)) estado = 'perdido';
        else if (desde > 1.5 * intervalo + 3) estado = 'en riesgo';
        else if (difDias(hoy(), proxima) <= 3) estado = 'le toca';
        else estado = 'activo';
      }
      return { c, pedidos: ps.length, total: sum(ps, pNeto), ultima, intervalo, desde, proxima, estado, ticket: ps.length ? sum(ps, pNeto) / ps.length : 0 };
    });
  });
}

// ---------- Inventario ----------
function analisisInventario() {
  const ventanaMax = 28;
  const ps = activos();
  const primera = ps.reduce((m, p) => p.fecha < m ? p.fecha : m, hoy());
  const W = Math.max(7, Math.min(ventanaMax, difDias(primera, hoy()) + 1));
  const desde = sumarDias(hoy(), -W + 1);
  const pr = pronostico();
  const ultimas = sum(ps.filter(p => p.fecha >= desde), pNeto);
  const ajusteTend = pr.ok && ultimas ? Math.max(0.5, Math.min(2, sum(pr.diario.slice(0, W), x => x.v) / ultimas)) : 1;
  return db.productos.filter(p => p.activo !== false).map(p => {
    const diarias = []; for (let i = 0; i < W; i++) { const f = sumarDias(desde, i); diarias.push(sum(ps.filter(x => x.fecha === f), x => sum(x.items.filter(it => it.productoId === p.id), it => +it.cant))); }
    const u = media(diarias) * ajusteTend, sd = desv(diarias);
    const s = stock(p.id), L = +db.config.leadTime || 5, cob = +db.config.cobertura || 15;
    const seguridad = Math.max(+p.stockMin || 0, Math.ceil(1.65 * sd * Math.sqrt(L)));
    const puntoPedido = Math.ceil(u * L + seguridad);
    const dias = u > 0 ? s / u : Infinity;
    const sugerido = Math.max(0, Math.ceil(u * (L + cob) + seguridad - s));
    let estado = 'ok';
    if (s <= 0) estado = 'agotado'; else if (s <= puntoPedido) estado = 'pedir ya'; else if (dias > 60 && u > 0) estado = 'exceso';
    return { p, stock: s, diaria: u, dias, agota: isFinite(dias) ? sumarDias(hoy(), Math.floor(dias)) : null, puntoPedido, seguridad, sugerido, estado, costo: costoProm(p.id), margen: p.precio ? (p.precio - costoProm(p.id)) / p.precio : 0 };
  });
}

// ---------- Caja proyectada ----------
function proyeccionCaja(dias = 60) {
  const pr = pronostico(dias);
  let saldo = saldoTotal() - sum(db.mensajeros, m => deudaMensajero(m.id));
  const inicial = saldo;
  const ult = resumen(sumarDias(hoy(), -59), hoy());
  const ratioCosto = ult.ventas ? ult.costo / ult.ventas : 0.55;
  const ticket = ult.pedidos ? ult.ventas / ult.pedidos : 30000;
  const domMenosEnvio = ult.pedidos ? (ult.domIng - ult.envios) / ult.pedidos : 0;
  // gastos recurrentes: el último registro de cada gasto marcado como fijo
  const rec = {};
  for (const g of db.gastos) if (g.recurrente) { const k = g.categoria + '|' + (g.descripcion || '').toLowerCase().trim(); if (!rec[k] || rec[k].fecha < g.fecha) rec[k] = g; }
  const recurrentes = Object.values(rec);
  let cobros = sum(porCobrar(), pTotal);
  const serie = []; let minimo = { v: saldo, f: hoy() }, negativo = null;
  for (let d = 1; d <= dias; d++) {
    const f = sumarDias(hoy(), d), dia = parseF(f).getDate();
    const v = pr.ok ? pr.diario[d - 1].v : 0;
    saldo += v * (1 - ratioCosto) + (v / ticket) * domMenosEnvio;
    if (d <= 3) { saldo += cobros / 3; }
    for (const g of recurrentes) if (Math.min(parseF(g.fecha).getDate(), parseF(finMes(mesDe(f))).getDate()) === dia) saldo -= +g.valor;
    serie.push({ f, v: saldo });
    if (saldo < minimo.v) minimo = { v: saldo, f };
    if (saldo < 0 && !negativo) negativo = f;
  }
  return { inicial, serie, minimo, negativo, recurrentes, gastoFijoMes: sum(recurrentes, g => +g.valor), ratioCosto };
}

// Punto de equilibrio: unidades al mes para cubrir los gastos fijos.
function puntoEquilibrio() {
  const pc = proyeccionCaja(31);
  const ult = resumen(sumarDias(hoy(), -59), hoy());
  const unidades = ult.unidades || 0;
  const contribucion = unidades ? (ult.ventas - ult.costo + ult.domIng - ult.envios) / unidades : media(db.productos.map(p => p.precio - costoProm(p.id)));
  const fijo = pc.gastoFijoMes || media(mesesAtras(3).map(mk => resumenMes(mk).gastos));
  const ueq = contribucion > 0 ? Math.ceil(fijo / contribucion) : Infinity;
  const mes = resumenMes(mesDe(hoy()));
  return { fijo, contribucion, unidades: ueq, porDia: ueq / 30, vendidasMes: mes.unidades };
}

// ---------- Motor de recomendaciones ----------
const NIVELES = { critico: { orden: 0, nombre: 'Crítico', }, alerta: { orden: 1, nombre: 'Atención', }, oportunidad: { orden: 2, nombre: 'Oportunidad', }, info: { orden: 3, nombre: 'Informativo', } };

function recomendaciones() {
  return memo('recs', () => {
    const R = []; const add = (nivel, area, titulo, detalle, extra = {}) => R.push({ nivel, area, titulo, detalle, ...extra });
    const H = hoy(), d30 = sumarDias(H, -29), d60 = sumarDias(H, -59);
    const ps30 = activos().filter(p => p.fecha >= d30);
    const todos30 = db.pedidos.filter(p => p.fecha >= d30);

    if (!db.pedidos.length && !db.compras.length) {
      add('info', 'Inicio', 'Empieza registrando tu primera compra y tu primer pedido', 'Entre más datos registres (zona del cliente, hora del pedido, gastos), más precisas serán las recomendaciones. Con 4 semanas de ventas los pronósticos empiezan a ser confiables.');
    }
    if (!bodegaCoord()) add('alerta', 'Rutas', 'Falta la ubicación de la bodega', 'Sin ella no se pueden calcular rutas ni costos de envío por zona. Ve a Configuración → Bodega.', { ir: 'config' });
    else if (db.config.bodega.lat == null) add('info', 'Rutas', 'Ubicación de la bodega aproximada', 'Pega las coordenadas exactas desde Google Maps para que las rutas sean más precisas.', { ir: 'config' });

    // --- Fugas de dinero ---
    for (const p of db.productos.filter(p => p.activo !== false)) {
      const c = costoProm(p.id); if (!c) continue;
      const m = (p.precio - c) / p.precio;
      if (m < 0) add('critico', 'Fugas', `Estás perdiendo plata con ${nombreProd(p)}`, `Lo vendes a ${fmt(p.precio)} y te cuesta ${fmt(c)}. Cada unidad pierde ${fmt(c - p.precio)}.`, { impacto: (c - p.precio) * 30 });
      else if (m < db.config.margenMin / 100) add('alerta', 'Fugas', `Margen bajo en ${nombreProd(p)}: ${pct(m)}`, `Tu mínimo es ${db.config.margenMin}%. Para llegar a él, el precio debería ser ${fmt(c / (1 - db.config.margenMin / 100))} o negociar un costo de ${fmt(p.precio * (1 - db.config.margenMin / 100))}.`);
    }
    const ent30 = ps30.filter(p => p.estado === 'entregado');
    const subsidio = sum(ent30, p => (+p.costoEnvio || 0) - (+p.domicilio || 0));
    if (subsidio > 0 && ent30.length >= 3) {
      const zonas = analisisZonas(30).filter(z => z.envioProm - z.domProm > 1000).slice(0, 3);
      add('alerta', 'Fugas', `Estás pagando ${fmt(subsidio)} de domicilios de tu bolsillo (últimos 30 días)`,
        `Lo que le pagas a los mensajeros supera lo que le cobras a los clientes por el envío.` + (zonas.length ? ` Donde más pierdes: ${zonas.map(z => `${z.nombre} (te cuesta ${fmt(z.envioProm)}, cobras ${fmt(z.domProm)})`).join('; ')}. Sugerencia: tarifa de domicilio por zona o domicilio gratis solo desde cierto monto.` : ''), { impacto: subsidio });
    }
    const deudas = porCobrar().filter(p => difDias(p.fecha, H) > 3);
    if (deudas.length) {
      const viejas = deudas.filter(p => difDias(p.fecha, H) > 15);
      add(viejas.length ? 'critico' : 'alerta', 'Fugas', `${deudas.length} pedido(s) sin pagar hace más de 3 días: ${fmt(sum(deudas, pTotal))}`,
        `Clientes: ${deudas.slice(0, 5).map(p => `${cliente(p.clienteId)?.nombre || '?'} (#${p.num}, hace ${difDias(p.fecha, H)} días)`).join(', ')}${deudas.length > 5 ? '…' : ''}. Cóbralos o revisa si el mensajero recibió el dinero.`, { impacto: sum(deudas, pTotal), ir: 'pedidos' });
    }
    const faltCaja = db.arqueos.filter(a => a.fecha >= d60 && a.diferencia < 0);
    if (faltCaja.length) add('critico', 'Fugas', `Faltante de caja: ${fmt(-sum(faltCaja, a => a.diferencia))} en ${faltCaja.length} arqueo(s)`, `El dinero contado fue menor al que el sistema esperaba. Revisa ventas registradas como pagadas que no entraron, vueltos y pagos sin registrar.`, { impacto: -sum(faltCaja, a => a.diferencia), ir: 'caja' });
    const ultArq = db.arqueos.reduce((m, a) => a.fecha > m ? a.fecha : m, '');
    if (db.pedidos.length > 10 && (!ultArq || difDias(ultArq, H) > 7)) add('info', 'Control', 'Haz un arqueo de caja', `${ultArq ? 'El último fue hace ' + difDias(ultArq, H) + ' días' : 'Nunca has hecho uno'}. Contar el efectivo cada semana es la forma más rápida de detectar dinero que se pierde.`, { ir: 'caja' });
    const merma = db.ajustes.filter(a => a.fecha >= d60 && a.cant < 0 && a.motivo !== 'Degustación / muestra');
    if (merma.length) {
      const v = sum(merma, a => -a.cant * costoProm(a.productoId, a.fecha));
      add(v > 50000 ? 'critico' : 'alerta', 'Fugas', `Faltantes de inventario: ${fmtN(-sum(merma, a => +a.cant))} unidades (${fmt(v)}) en 60 días`, `Motivos: ${[...new Set(merma.map(a => a.motivo))].join(', ')}. Haz conteos físicos frecuentes y revisa quién tiene acceso a la bodega.`, { impacto: v, ir: 'inventario' });
    }
    // gastos anómalos por categoría (mes actual vs los 3 anteriores)
    const mk = mesDe(H), prev = mesesAtras(4).slice(0, 3);
    for (const cat of db.config.categorias) {
      const hist = prev.map(m => resumenMes(m).porCat[cat] || 0); const act = resumenMes(mk).porCat[cat] || 0;
      const m = media(hist), s = desv(hist);
      if (hist.filter(x => x > 0).length >= 2 && act > m * 1.3 && act > m + 2 * s && act - m > 20000)
        add('alerta', 'Fugas', `Gasto de ${cat} inusualmente alto este mes`, `Llevas ${fmt(act)} y lo normal es ${fmt(m)}. Revisa si hay cobros repetidos o gastos que no corresponden.`, { impacto: act - m, ir: 'gastos' });
    }
    // gastos posiblemente duplicados
    const gs = db.gastos.filter(g => g.fecha >= d60).sort((a, b) => a.fecha < b.fecha ? -1 : 1);
    const dup = [];
    for (let i = 0; i < gs.length; i++) for (let j = i + 1; j < gs.length && difDias(gs[i].fecha, gs[j].fecha) <= 3; j++)
      if (gs[i].categoria === gs[j].categoria && +gs[i].valor === +gs[j].valor) dup.push([gs[i], gs[j]]);
    if (dup.length) add('alerta', 'Fugas', `${dup.length} gasto(s) posiblemente duplicado(s)`, dup.slice(0, 4).map(([a, b]) => `${a.categoria} ${fmt(a.valor)} el ${fechaCorta(a.fecha)} y el ${fechaCorta(b.fecha)}`).join('; ') + '. Verifica que no lo hayas pagado dos veces.', { impacto: sum(dup, d => +d[0].valor), ir: 'gastos' });
    const r30 = resumen(d30, H), sub30 = sum(ps30, pSubtotal);
    if (sub30 && r30.descuentos / sub30 > 0.08) add('alerta', 'Fugas', `Los descuentos se comen el ${pct(r30.descuentos / sub30)} de tus ventas`, `${fmt(r30.descuentos)} en descuentos los últimos 30 días. Define una política clara (p. ej. solo por volumen o clientes frecuentes).`, { impacto: r30.descuentos });
    const canc = todos30.filter(p => p.estado === 'cancelado');
    if (todos30.length >= 10 && canc.length / todos30.length > 0.1) add('alerta', 'Operación', `${pct(canc.length / todos30.length)} de los pedidos se cancelan`, `${canc.length} cancelaciones en 30 días. Motivos registrados: ${[...new Set(canc.map(p => p.motivoCancelacion || 'sin motivo'))].join(', ')}.`);
    const borrados = db.bitacora.filter(b => b.t.slice(0, 10) >= d30 && /eliminó (pedido|compra|gasto)/.test(b.accion));
    if (borrados.length >= 3) add('alerta', 'Control', `${borrados.length} registros eliminados en 30 días`, 'Borrar pedidos, compras o gastos puede ocultar errores o fugas. Revisa la bitácora en Configuración.', { ir: 'config' });
    // retorno de la publicidad por canal
    const pub = db.gastos.filter(g => g.fecha >= d30 && g.categoria === 'Publicidad');
    const porCanal = {}; for (const g of pub) porCanal[g.canal || 'General'] = (porCanal[g.canal || 'General'] || 0) + +g.valor;
    for (const [canal, inv] of Object.entries(porCanal)) {
      const psC = canal === 'General' ? ps30 : ps30.filter(p => p.canal === canal);
      const margen = sum(psC, p => pNeto(p) - pCosto(p));
      if (canal !== 'General' && inv > margen) add('alerta', 'Mercadeo', `La publicidad en ${canal} no se está pagando`, `Invertiste ${fmt(inv)} y los pedidos de ${canal} dejaron ${fmt(margen)} de margen bruto en 30 días.`, { impacto: inv - margen });
      else if (canal !== 'General' && inv > 0) add('info', 'Mercadeo', `Cada $1 en publicidad de ${canal} deja ${fmtN(margen / inv, 1)} de margen`, `Inversión ${fmt(inv)} → margen bruto ${fmt(margen)} (30 días).`);
    }
    if (db.config.ultimoRespaldo == null ? db.pedidos.length > 5 : difDias(db.config.ultimoRespaldo.slice(0, 10), H) > 7)
      add('alerta', 'Control', 'Haz una copia de seguridad', 'Tus datos solo están en este computador. Descarga un respaldo y guárdalo en iCloud, Google Drive o una memoria.', { ir: 'config' });

    // --- Caja ---
    const pc = proyeccionCaja(60);
    if (pc.inicial < 0 && !db.movimientos.some(m => m.tipo === 'aporte') && !db.cuentas.some(c => +c.saldoInicial)) add('alerta', 'Caja', 'Registra con cuánto dinero empezaste', `Las cuentas muestran ${fmt(saldoTotal())} porque el sistema no sabe cuánto dinero tenías al empezar. Ve a Caja y bancos → Aporte de capital, o pon los saldos iniciales en Configuración.`, { ir: 'caja' });
    else if (pc.inicial < 0) add('critico', 'Caja', `Tu caja está en negativo: ${fmt(pc.inicial)}`, 'Revisa que todos los ingresos estén registrados o haz un arqueo. Si es real, necesitas un aporte de capital ya.', { ir: 'caja' });
    else if (pc.negativo) add('critico', 'Caja', `Te quedarías sin dinero hacia el ${fechaCorta(pc.negativo)}`, `Con el ritmo de ventas actual y tus gastos fijos (${fmt(pc.gastoFijoMes)}/mes), la caja proyectada llega a ${fmt(pc.minimo.v)} el ${fechaCorta(pc.minimo.f)}. Reduce gastos, cobra la cartera o busca un aporte antes de esa fecha.`, { ir: 'analisis' });
    const pe = puntoEquilibrio();
    if (isFinite(pe.unidades) && pe.fijo > 0) {
      const dm = parseF(H).getDate(), dMes = parseF(finMes(mk)).getDate();
      const proy = pe.vendidasMes / dm * dMes;
      add(proy < pe.unidades ? 'alerta' : 'info', 'Caja', `Punto de equilibrio: ${fmtN(pe.unidades)} bolsas al mes (${fmtN(pe.porDia, 1)} por día)`,
        `Con gastos fijos de ${fmt(pe.fijo)} y una ganancia de ${fmt(pe.contribucion)} por bolsa. Este mes llevas ${fmtN(pe.vendidasMes)} y vas hacia ${fmtN(proy)}.` + (proy < pe.unidades ? ` Te faltan ~${fmtN(pe.unidades - proy)} bolsas para no perder.` : ''));
    }

    // --- Inventario ---
    if (db.compras.length || db.pedidos.length) for (const it of analisisInventario()) {
      const n = nombreProd(it.p);
      if (it.estado === 'agotado' && it.diaria === 0) add('alerta', 'Inventario', `No tienes ${n} en bodega`, 'Registra una compra cuando lo vuelvas a pedir.', { ir: 'inventario' });
      else if (it.estado === 'agotado') add('critico', 'Inventario', `${n} está agotado`, `Estás dejando de vender ~${fmtN(it.diaria, 1)} unidades al día. Pide ${fmtN(it.sugerido)} unidades ya.`, { impacto: it.diaria * it.p.precio * 7, ir: 'inventario' });
      else if (it.estado === 'pedir ya') add(it.dias < (+db.config.leadTime || 5) ? 'critico' : 'alerta', 'Inventario', `Pide ${n} hoy: se agota hacia el ${fechaCorta(it.agota)}`, `Quedan ${fmtN(it.stock)} unidades y vendes ~${fmtN(it.diaria, 1)} al día. El proveedor tarda ${db.config.leadTime} días. Cantidad sugerida: ${fmtN(it.sugerido)} (cubre ${db.config.cobertura} días + reserva de ${fmtN(it.seguridad)}).`, { ir: 'inventario' });
      else if (it.estado === 'exceso') add('info', 'Inventario', `Tienes ${n} para ${fmtN(it.dias)} días`, `Son ${fmt(it.stock * it.costo)} quietos en bodega. Considera una promoción o comprar menos la próxima vez (revisa también la fecha de tostión).`);
    }

    // --- Zonas ---
    const zs = analisisZonas(90);
    if (zs.length >= 2 && ps30.length >= 5) {
      const top = zs[0];
      add('oportunidad', 'Zonas', `${top.nombre} es tu mejor zona: ${pct(top.share)} de las ventas`, `${top.pedidos} pedidos y ${top.clientes} clientes en 90 días, ticket promedio ${fmt(top.ticket)}. Enfoca la publicidad de Instagram con segmentación a esta zona y pide referidos a esos clientes.`, { ir: 'analisis' });
      const crec = zs.filter(z => z.a30 > 0 && z.crecimiento > 0.5 && z.u30 > 50000).sort((a, b) => b.crecimiento - a.crecimiento)[0];
      if (crec) add('oportunidad', 'Zonas', `${crec.nombre} está creciendo: +${pct(crec.crecimiento)} vs el mes anterior`, `Pasó de ${fmt(crec.a30)} a ${fmt(crec.u30)}. Es buen momento para invertir más allí.`);
      const cae = zs.filter(z => z.a30 > 80000 && z.crecimiento < -0.4).sort((a, b) => a.crecimiento - b.crecimiento)[0];
      if (cae) add('alerta', 'Zonas', `Las ventas en ${cae.nombre} cayeron ${pct(-cae.crecimiento)}`, `De ${fmt(cae.a30)} a ${fmt(cae.u30)} en los últimos 30 días. Revisa si hubo quejas, demoras o un competidor nuevo.`);
      const malas = zs.filter(z => z.pedidos >= 3 && z.gananciaPedido < 3000);
      for (const z of malas.slice(0, 2)) add('alerta', 'Zonas', `Casi no ganas con los pedidos a ${z.nombre}`, `Ganancia promedio por pedido: ${fmt(z.gananciaPedido)} (el envío cuesta ${fmt(z.envioProm)}). Sube el domicilio en esa zona o pide un monto mínimo.`);
      const nuevaZ = zs.filter(z => z.pedidos <= 3 && z.ticket > top.ticket * 1.2)[0];
      if (nuevaZ) add('oportunidad', 'Zonas', `En ${nuevaZ.nombre} compran más por pedido`, `Ticket promedio ${fmt(nuevaZ.ticket)} vs ${fmt(top.ticket)} en tu zona principal, pero con pocos pedidos. Puede ser un mercado sin explotar.`);
    }
    const sinZona = ps30.filter(p => !pZona(p)).length;
    if (sinZona > 2) add('info', 'Datos', `${sinZona} pedidos recientes sin zona`, 'Asigna la localidad o barrio a tus clientes para que el análisis por zonas y las rutas funcionen bien.', { ir: 'clientes' });

    // --- Días y horas ---
    const tm = analisisTiempo(90);
    if (tm.total >= 15) {
      const ord = tm.dia.slice().sort((a, b) => b.prom - a.prom);
      const mejor = ord[0], peor = ord[ord.length - 1];
      const anterior = DIAS[(mejor.d + 6) % 7];
      add('oportunidad', 'Días', `Los ${mejor.nombre.toLowerCase()} vendes más (${fmt(mejor.prom)} en promedio)`, `Ten inventario y mensajeros listos ese día. Publica en Instagram y WhatsApp el ${anterior.toLowerCase()} en la noche. El día más flojo es ${peor.nombre.toLowerCase()} (${fmt(peor.prom)}): úsalo para promociones o para reponer inventario.`);
      const hmax = tm.horas.indexOf(Math.max(...tm.horas));
      if (tm.horas[hmax] > 0) add('oportunidad', 'Días', `La mayoría de pedidos llegan entre las ${hmax}:00 y las ${hmax + 1}:00`, `Publica historias y estados de WhatsApp una hora antes (${(hmax + 23) % 24}:00) y responde rápido en esa franja.`);
    }

    // --- Clientes ---
    const cl = analisisClientes();
    const toca = cl.filter(x => x.estado === 'le toca');
    if (toca.length) add('oportunidad', 'Clientes', `${toca.length} cliente(s) deberían volver a comprar en estos días`, `${toca.slice(0, 6).map(x => `${x.c.nombre} (cada ~${Math.round(x.intervalo)} días)`).join(', ')}. Escríbeles por WhatsApp antes de que compren en otro lado.`, { ir: 'clientes' });
    const riesgo = cl.filter(x => x.estado === 'en riesgo').sort((a, b) => b.total - a.total);
    if (riesgo.length) add('alerta', 'Clientes', `${riesgo.length} cliente(s) en riesgo de perderse`, `Ya pasaron más días de lo normal sin comprar: ${riesgo.slice(0, 5).map(x => `${x.c.nombre} (hace ${x.desde} días)`).join(', ')}. Envíales una oferta de regreso.`, { impacto: sum(riesgo, x => x.ticket), ir: 'clientes' });
    const conCompras = cl.filter(x => x.pedidos);
    if (conCompras.length >= 10) {
      const rec = conCompras.filter(x => x.pedidos > 1).length / conCompras.length;
      add(rec < 0.3 ? 'alerta' : 'info', 'Clientes', `${pct(rec)} de tus clientes ha vuelto a comprar`, rec < 0.3 ? 'La recompra es baja. Prueba una tarjeta de fidelidad (la 6.ª bolsa con descuento) o una suscripción mensual con entrega automática.' : 'Sigue cuidando a los recurrentes: son la base estable de tus ventas.');
      const ord = conCompras.slice().sort((a, b) => b.total - a.total); const top = ord.slice(0, Math.max(1, Math.ceil(ord.length * 0.2)));
      add('info', 'Clientes', `El 20% de tus clientes genera el ${pct(sum(top, x => x.total) / sum(ord, x => x.total))} de las ventas`, `Tus mejores clientes: ${top.slice(0, 5).map(x => x.c.nombre).join(', ')}. Trátalos de forma especial.`);
    }

    // --- Mix de productos ---
    const p500 = db.productos.find(p => p.gramos >= 500 && p.activo !== false), p250 = db.productos.find(p => p.gramos && p.gramos <= 250 && p.activo !== false);
    if (p500 && p250 && costoProm(p500.id) && costoProm(p250.id)) {
      const g5 = (p500.precio - costoProm(p500.id)), g2 = (p250.precio - costoProm(p250.id));
      if (g5 > g2 * 1.4) add('oportunidad', 'Productos', `Cada bolsa de ${p500.presentacion} deja ${fmt(g5)}; la de ${p250.presentacion} deja ${fmt(g2)}`, `Empuja la presentación grande: p. ej. "domicilio gratis llevando 500 g" o un combo de 2 × ${p500.presentacion}.`);
    }

    // --- Pronóstico ---
    const pr = pronostico();
    if (pr.ok && pr.n >= 14) {
      const mesAnt = resumenMes(mesesAtras(2)[0]).ventas;
      const c = pr.crecimientoSemanal;
      add(c < -0.03 ? 'alerta' : 'info', 'Pronóstico', `Este mes cerrarías en ~${fmt(pr.mesActual.proyectado)} en ventas`, `Rango probable: ${fmt(pr.mesActual.lo)} – ${fmt(pr.mesActual.hi)}${mesAnt ? ` (mes anterior: ${fmt(mesAnt)})` : ''}. Tendencia: ${c >= 0 ? '+' : ''}${pct(c)} por semana. Confianza ${pr.confianza}.`, { ir: 'analisis' });
    }
    // --- Logística ---
    const cal = calibracion();
    if (cal.muestras >= 5 && cal.global > 1.25) add('info', 'Rutas', `Tus entregas toman ${pct(cal.global - 1)} más de lo esperado`, 'El sistema ya ajustó los tiempos con tus datos reales. Si es por esperas en portería, pide al cliente estar listo cuando el mensajero salga (puedes enviarle el aviso por WhatsApp).');
    const pend = db.pedidos.filter(p => p.estado === 'pendiente');
    if (pend.length) add(pend.some(p => difDias(p.fecha, H) >= 1) ? 'alerta' : 'info', 'Rutas', `${pend.length} pedido(s) por despachar`, 'Ve a Despachos y rutas para calcular el mejor orden de entrega y la mejor hora de salida.', { ir: 'despachos' });

    return R.sort((a, b) => NIVELES[a.nivel].orden - NIVELES[b.nivel].orden || (b.impacto || 0) - (a.impacto || 0));
  });
}
function salud() {
  const r = recomendaciones();
  const c = r.filter(x => x.nivel === 'critico').length, a = r.filter(x => x.nivel === 'alerta').length;
  return Math.round(100 * Math.exp(-(0.14 * c + 0.05 * a)));
}
