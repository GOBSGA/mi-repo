// Gráficas SVG sin dependencias (funcionan sin internet).
const SERIE = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
const SECUENCIAL = ['#f4f8fd', '#cce3fd', '#9dc8f7', '#6aabf1', '#338ced', '#2370cd', '#1757ac', '#0e3d7e'];

function escalaNice(max) {
  if (max <= 0) return { max: 1, paso: 1 };
  const e = Math.pow(10, Math.floor(Math.log10(max))); const r = max / e;
  const paso = (r <= 1.5 ? 0.25 : r <= 3 ? 0.5 : r <= 6 ? 1 : 2) * e;
  return { max: Math.ceil(max / paso) * paso, paso };
}
const corto = v => { const s = v < 0 ? '-$' : '$', a = Math.abs(v); return a >= 1e6 ? s + fmtN(a / 1e6, 1) + ' M' : a >= 1e3 ? s + fmtN(a / 1e3, 0) + ' mil' : s + fmtN(a); };

// Barras agrupadas. series: [{nombre, color, valores[], proyectado?: bool[]}]
function gBarras({ etiquetas, series, alto = 220, formato = fmt, ejeY = corto }) {
  if (!series.some(s => s.valores.some(v => v))) return '<div class="vacio">Aún no hay datos para esta gráfica.</div>';
  const W = 640, H = alto, ml = 58, mr = 8, mt = 10, mb = 26;
  const max = Math.max(1, ...series.flatMap(s => s.valores));
  const { max: ym, paso } = escalaNice(max);
  const iw = W - ml - mr, ih = H - mt - mb, gw = iw / etiquetas.length;
  const bw = Math.max(4, Math.min(28, (gw - 10) / series.length - 2));
  let s = `<svg viewBox="0 0 ${W} ${H}" class="graf" role="img"><defs><pattern id="rayas" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="#cce3fd"/><line x1="0" y1="0" x2="0" y2="6" stroke="#257de0" stroke-width="2"/></pattern></defs>`;
  for (let v = 0; v <= ym + 1e-9; v += paso) { const y = mt + ih - v / ym * ih; s += `<line x1="${ml}" x2="${W - mr}" y1="${y}" y2="${y}" class="grid"/><text x="${ml - 6}" y="${y + 4}" class="eje" text-anchor="end">${ejeY(v)}</text>`; }
  etiquetas.forEach((et, i) => {
    const x0 = ml + i * gw + (gw - series.length * (bw + 2)) / 2;
    series.forEach((se, k) => {
      const v = se.valores[i] || 0, h = Math.max(0, v / ym * ih), x = x0 + k * (bw + 2), y = mt + ih - h;
      const proy = se.proyectado && se.proyectado[i];
      const r = Math.min(4, h / 2, bw / 2);
      const path = h > 0 ? `M${x},${y + h} V${y + r} Q${x},${y} ${x + r},${y} H${x + bw - r} Q${x + bw},${y} ${x + bw},${y + r} V${y + h} Z` : '';
      s += `<g data-tip="${esc(et)} · ${esc(se.nombre)}${proy ? ' (proyección)' : ''}: ${esc(formato(v))}"><rect x="${x - 1}" y="${mt}" width="${bw + 2}" height="${ih}" fill="transparent"/>${path ? `<path d="${path}" fill="${proy ? 'url(#rayas)' : se.color}"/>` : ''}</g>`;
    });
    s += `<text x="${ml + i * gw + gw / 2}" y="${H - 8}" class="eje" text-anchor="middle">${esc(et)}</text>`;
  });
  s += `<line x1="${ml}" x2="${W - mr}" y1="${mt + ih}" y2="${mt + ih}" class="base"/></svg>`;
  const ley = series.length > 1 || series.some(x => x.proyectado?.some(Boolean));
  return s + (ley ? `<div class="leyenda">${series.map(x => `<span><i style="background:${x.color}"></i>${esc(x.nombre)}</span>`).join('')}${series.some(x => x.proyectado?.some(Boolean)) ? '<span><i class="rayas"></i>Proyección</span>' : ''}</div>` : '');
}

// Línea real + pronóstico con banda de incertidumbre.
function gPronostico(real, pron, { alto = 240 } = {}) {
  const W = 640, H = alto, ml = 58, mr = 12, mt = 10, mb = 26;
  const pts = real.concat(pron); if (!pts.length) return '';
  const max = Math.max(1, ...real.map(p => p.v), ...pron.map(p => p.hi));
  const { max: ym, paso } = escalaNice(max);
  const iw = W - ml - mr, ih = H - mt - mb, n = pts.length;
  const X = i => ml + (n === 1 ? iw / 2 : i / (n - 1) * iw), Y = v => mt + ih - v / ym * ih;
  let s = `<svg viewBox="0 0 ${W} ${H}" class="graf" role="img">`;
  for (let v = 0; v <= ym + 1e-9; v += paso) s += `<line x1="${ml}" x2="${W - mr}" y1="${Y(v)}" y2="${Y(v)}" class="grid"/><text x="${ml - 6}" y="${Y(v) + 4}" class="eje" text-anchor="end">${corto(v)}</text>`;
  const r0 = real.length;
  if (pron.length) {
    const up = pron.map((p, i) => `${X(r0 + i)},${Y(p.hi)}`), lo = pron.map((p, i) => `${X(r0 + i)},${Y(p.lo)}`).reverse();
    const ancla = r0 ? `${X(r0 - 1)},${Y(real[r0 - 1].v)}` : '';
    s += `<polygon points="${[ancla, ...up, ...lo, ancla].filter(Boolean).join(' ')}" fill="#cce3fd" opacity=".7"/>`;
    s += `<polyline points="${[ancla, ...pron.map((p, i) => `${X(r0 + i)},${Y(p.v)}`)].filter(Boolean).join(' ')}" fill="none" stroke="#257de0" stroke-width="2" stroke-dasharray="5 4"/>`;
    s += `<line x1="${X(Math.max(0, r0 - 1))}" x2="${X(Math.max(0, r0 - 1))}" y1="${mt}" y2="${mt + ih}" class="grid" stroke-dasharray="2 3"/><text x="${X(Math.max(0, r0 - 1)) + 4}" y="${mt + 10}" class="eje">hoy</text>`;
  }
  if (r0) s += `<polyline points="${real.map((p, i) => `${X(i)},${Y(p.v)}`).join(' ')}" fill="none" stroke="#257de0" stroke-width="2"/>`;
  const cada = Math.ceil(n / 9);
  pts.forEach((p, i) => {
    const tip = i < r0 ? `${p.et}: ${fmt(p.v)} (real)` : `${p.et}: ${fmt(p.v)} proyectado (rango ${fmt(p.lo)} – ${fmt(p.hi)})`;
    s += `<g data-tip="${esc(tip)}"><rect x="${X(i) - iw / n / 2}" y="${mt}" width="${iw / n}" height="${ih}" fill="transparent"/><circle cx="${X(i)}" cy="${Y(p.v)}" r="3" fill="${i < r0 ? '#257de0' : '#fff'}" stroke="#257de0" stroke-width="1.5"/></g>`;
    if (i % cada === 0) s += `<text x="${X(i)}" y="${H - 8}" class="eje" text-anchor="middle">${esc(p.et)}</text>`;
  });
  s += `<line x1="${ml}" x2="${W - mr}" y1="${mt + ih}" y2="${mt + ih}" class="base"/></svg>`;
  return s + `<div class="leyenda"><span><i style="background:#257de0"></i>Real</span><span><i class="punteada"></i>Pronóstico</span><span><i style="background:#cce3fd"></i>Rango probable (80%)</span></div>`;
}

// Línea simple (p. ej. caja proyectada), marca la línea de cero.
function gLinea(puntos, { alto = 200 } = {}) {
  const W = 640, H = alto, ml = 58, mr = 12, mt = 10, mb = 26;
  if (!puntos.length) return '';
  const vs = puntos.map(p => p.v); let mn = Math.min(0, ...vs), mx = Math.max(1, ...vs);
  const pad = (mx - mn) * 0.08; mn -= mn < 0 ? pad : 0; mx += pad;
  const iw = W - ml - mr, ih = H - mt - mb, n = puntos.length;
  const X = i => ml + i / Math.max(1, n - 1) * iw, Y = v => mt + ih - (v - mn) / (mx - mn) * ih;
  let s = `<svg viewBox="0 0 ${W} ${H}" class="graf" role="img">`;
  for (let k = 0; k <= 4; k++) { const v = mn + (mx - mn) * k / 4; s += `<line x1="${ml}" x2="${W - mr}" y1="${Y(v)}" y2="${Y(v)}" class="grid"/><text x="${ml - 6}" y="${Y(v) + 4}" class="eje" text-anchor="end">${corto(v)}</text>`; }
  if (mn < 0) s += `<line x1="${ml}" x2="${W - mr}" y1="${Y(0)}" y2="${Y(0)}" stroke="#d03b3b" stroke-width="1.5"/><text x="${W - mr}" y="${Y(0) - 4}" class="eje" text-anchor="end" fill="#b42318">$0</text>`;
  s += `<polyline points="${puntos.map((p, i) => `${X(i)},${Y(p.v)}`).join(' ')}" fill="none" stroke="#257de0" stroke-width="2"/>`;
  const cada = Math.ceil(n / 8);
  puntos.forEach((p, i) => {
    s += `<g data-tip="${esc(p.et)}: ${esc(fmt(p.v))}"><rect x="${X(i) - iw / n / 2}" y="${mt}" width="${iw / n}" height="${ih}" fill="transparent"/>${p.v < 0 ? `<circle cx="${X(i)}" cy="${Y(p.v)}" r="2.5" fill="#d03b3b"/>` : ''}</g>`;
    if (i % cada === 0) s += `<text x="${X(i)}" y="${H - 8}" class="eje" text-anchor="middle">${esc(p.et)}</text>`;
  });
  return s + '</svg>';
}

// Mapa de calor día × hora (cantidad de pedidos).
function gCalor(matriz) {
  const W = 640, cw = 22, ch = 22, ml = 76, mt = 18;
  const max = Math.max(1, ...matriz.flat());
  const orden = [1, 2, 3, 4, 5, 6, 0];
  let s = `<svg viewBox="0 0 ${W} ${mt + ch * 7 + 26}" class="graf" role="img">`;
  for (let h = 0; h < 24; h++) if (h % 2 === 0) s += `<text x="${ml + h * cw + cw / 2}" y="12" class="eje" text-anchor="middle">${h}h</text>`;
  orden.forEach((d, fi) => {
    s += `<text x="${ml - 6}" y="${mt + fi * ch + ch / 2 + 4}" class="eje" text-anchor="end">${DIAS[d]}</text>`;
    for (let h = 0; h < 24; h++) {
      const v = matriz[d][h], k = v ? Math.min(7, 1 + Math.floor(v / max * 6.999)) : 0;
      s += `<rect x="${ml + h * cw + 1}" y="${mt + fi * ch + 1}" width="${cw - 2}" height="${ch - 2}" rx="3" fill="${SECUENCIAL[k]}" data-tip="${DIAS[d]} ${h}:00–${h + 1}:00 · ${v} pedido(s)"/>`;
    }
  });
  s += `<text x="${ml}" y="${mt + ch * 7 + 18}" class="eje">Menos</text>`;
  SECUENCIAL.forEach((c, i) => s += `<rect x="${ml + 40 + i * 16}" y="${mt + ch * 7 + 8}" width="14" height="12" rx="2" fill="${c}"/>`);
  s += `<text x="${ml + 40 + 8 * 16 + 4}" y="${mt + ch * 7 + 18}" class="eje">Más pedidos</text>`;
  return s + '</svg>';
}

// Proyección simple lat/lng → SVG (Bogotá es pequeña, no hace falta más).
function proyector(puntos, W, H, m = 30) {
  const lats = puntos.map(p => p.lat), lngs = puntos.map(p => p.lng);
  let la0 = Math.min(...lats), la1 = Math.max(...lats), lo0 = Math.min(...lngs), lo1 = Math.max(...lngs);
  const span = Math.max(la1 - la0, (lo1 - lo0), 0.02) / 2, cla = (la0 + la1) / 2, clo = (lo0 + lo1) / 2;
  const esc2 = Math.min((W - 2 * m), (H - 2 * m)) / (2 * span);
  return p => ({ x: W / 2 + (p.lng - clo) * esc2, y: H / 2 - (p.lat - cla) * esc2 });
}
function gMapaZonas(zonas, bodega) {
  const W = 640, H = 420;
  const pts = zonas.filter(z => ZONA[z.id]).map(z => ({ ...ZONA[z.id], z }));
  const todas = ZONAS.filter(z => !['chia', 'cota', 'lacalera', 'funza', 'mosquera'].includes(z.id) || pts.some(p => p.id === z.id));
  const P = proyector(pts.concat(bodega ? [bodega] : []), W, H, 50);
  const max = Math.max(1, ...pts.map(p => p.z.ventas));
  let s = `<svg viewBox="0 0 ${W} ${H}" class="graf mapa" role="img"><rect width="${W}" height="${H}" fill="#fafaf7" rx="8"/>`;
  for (const z of todas) { const q = P(z); if (q.x < 0 || q.x > W || q.y < 0 || q.y > H) continue; s += `<circle cx="${q.x}" cy="${q.y}" r="3" fill="#cfcac0"/><text x="${q.x}" y="${q.y + 14}" class="eje" text-anchor="middle" opacity=".55">${esc(z.nombre)}</text>`; }
  for (const p of pts.sort((a, b) => b.z.ventas - a.z.ventas)) {
    const q = P(p), r = 5 + Math.sqrt(p.z.ventas / max) * 22;
    s += `<g data-tip="${esc(p.nombre)}: ${fmt(p.z.ventas)} · ${p.z.pedidos} pedidos · ${pct(p.z.share)} del total · ganancia/pedido ${fmt(p.z.gananciaPedido)}"><circle cx="${q.x}" cy="${q.y}" r="${r}" fill="#257de0" fill-opacity=".55" stroke="#fff" stroke-width="2"/></g>`;
    if (p.z.share >= 0.08) s += `<text x="${q.x}" y="${q.y - r - 4}" class="eje fuerte" text-anchor="middle" pointer-events="none">${esc(p.nombre)}</text>`;
  }
  if (bodega) { const q = P(bodega); s += `<g data-tip="Tu bodega"><rect x="${q.x - 7}" y="${q.y - 7}" width="14" height="14" rx="3" fill="#5b3a1e" stroke="#fff" stroke-width="2"/></g>`; }
  return s + '</svg><div class="leyenda"><span><i style="background:#257de0;opacity:.6;border-radius:50%"></i>Ventas (tamaño = monto)</span><span><i style="background:#5b3a1e"></i>Bodega</span></div>';
}
function gMapaRutas(origen, rutas) {
  const W = 640, H = 400;
  const pts = [origen, ...rutas.flatMap(r => r.orden)];
  const P = proyector(pts, W, H, 36);
  let s = `<svg viewBox="0 0 ${W} ${H}" class="graf mapa" role="img"><rect width="${W}" height="${H}" fill="#fafaf7" rx="8"/>`;
  for (const z of ZONAS) { const q = P(z); if (q.x > 0 && q.x < W && q.y > 0 && q.y < H) s += `<text x="${q.x}" y="${q.y}" class="eje" text-anchor="middle" opacity=".4">${esc(z.nombre)}</text>`; }
  rutas.forEach((r, k) => {
    const col = SERIE[k % SERIE.length];
    const camino = [origen, ...r.orden, origen].map(P);
    s += `<polyline points="${camino.map(q => `${q.x},${q.y}`).join(' ')}" fill="none" stroke="${col}" stroke-width="2" stroke-linejoin="round"/>`;
    r.orden.forEach((st, i) => { const q = P(st); s += `<g data-tip="${esc(r.nombre)} · parada ${i + 1}: ${esc(cliente(st.pedido.clienteId)?.nombre || '')} · llega ~${hhmm(r.sim.etas[i])}"><circle cx="${q.x}" cy="${q.y}" r="10" fill="${col}" stroke="#fff" stroke-width="2"/><text x="${q.x}" y="${q.y + 4}" text-anchor="middle" class="num-parada">${i + 1}</text></g>`; });
  });
  const o = P(origen); s += `<g data-tip="Bodega (salida)"><rect x="${o.x - 8}" y="${o.y - 8}" width="16" height="16" rx="3" fill="#5b3a1e" stroke="#fff" stroke-width="2"/></g>`;
  return s + `</svg><div class="leyenda">${rutas.map((r, k) => `<span><i style="background:${SERIE[k % SERIE.length]}"></i>${esc(r.nombre)}</span>`).join('')}<span><i style="background:#5b3a1e"></i>Bodega</span></div>`;
}

// Tooltip compartido
document.addEventListener('mousemove', e => {
  const tip = document.getElementById('tip'); if (!tip) return;
  const t = e.target.closest && e.target.closest('[data-tip]');
  if (!t) { tip.style.display = 'none'; return; }
  tip.textContent = t.getAttribute('data-tip'); tip.style.display = 'block';
  const x = Math.min(e.clientX + 14, window.innerWidth - tip.offsetWidth - 8);
  tip.style.left = x + 'px'; tip.style.top = (e.clientY + 14) + 'px';
});
