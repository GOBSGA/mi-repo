// Planeación de rutas de entrega: distancia, modelo de tráfico de Bogotá
// que aprende de los tiempos reales, orden óptimo de paradas y hora de salida.

function parseCoords(txt) {
  if (!txt) return null;
  const m = String(txt).match(/@?(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)/);
  if (!m) return null;
  const lat = +m[1], lng = +m[2];
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return { lat, lng };
}
function km(a, b) {
  const R = 6371, r = x => x * Math.PI / 180;
  const dLat = r(b.lat - a.lat), dLng = r(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h)) * 1.4; // 1.4 = las calles no van en línea recta
}
function bodegaCoord() {
  const b = db.config.bodega;
  if (b.lat != null && b.lng != null) return { lat: +b.lat, lng: +b.lng, aprox: false };
  if (b.zona && ZONA[b.zona]) return { ...ZONA[b.zona], aprox: true };
  return null;
}
function coordPedido(p) {
  if (p.lat != null && p.lng != null) return { lat: +p.lat, lng: +p.lng, aprox: false };
  const c = cliente(p.clienteId);
  if (c && c.lat != null && c.lng != null) return { lat: +c.lat, lng: +c.lng, aprox: false };
  const z = ZONA[pZona(p)];
  return z ? { lat: z.lat, lng: z.lng, aprox: true } : null;
}

// Velocidad promedio de moto en Bogotá (km/h) según la hora: horas pico
// de la mañana (6–9) y de la tarde (17–20) son las más lentas.
const PERFIL_VELOCIDAD = [32, 34, 35, 35, 34, 28, 17, 15, 16, 23, 25, 22, 19, 20, 23, 23, 19, 13, 12, 14, 24, 28, 30, 32];
const BANDAS = [
  { id: 'madrugada', nombre: 'Madrugada (0–6)', de: 0, a: 6 },
  { id: 'picoam', nombre: 'Pico mañana (6–9)', de: 6, a: 9 },
  { id: 'manana', nombre: 'Media mañana (9–12)', de: 9, a: 12 },
  { id: 'mediodia', nombre: 'Mediodía (12–14)', de: 12, a: 14 },
  { id: 'tarde', nombre: 'Tarde (14–17)', de: 14, a: 17 },
  { id: 'picopm', nombre: 'Pico tarde (17–20)', de: 17, a: 20 },
  { id: 'noche', nombre: 'Noche (20–24)', de: 20, a: 24 },
];
const bandaDe = minDia => { const h = Math.floor(((minDia / 60) % 24 + 24) % 24); return BANDAS.find(b => h >= b.de && h < b.a); };

// Aprende de las entregas reales: compara el tiempo que tomó cada tramo con
// lo que el modelo esperaba, por franja horaria.
function calibracion() {
  return memo('calib', () => {
    const porRuta = {};
    for (const p of db.pedidos) if (p.rutaId && p.tSalida && p.tEntrega && p.estado === 'entregado') (porRuta[p.rutaId] ||= []).push(p);
    const ratios = {}; const todos = [];
    const origen = bodegaCoord(); if (!origen) return { factor: () => 1, muestras: 0, porBanda: {} };
    for (const ps of Object.values(porRuta)) {
      ps.sort((a, b) => a.orden - b.orden);
      let pos = origen, t = new Date(ps[0].tSalida);
      for (const p of ps) {
        const c = coordPedido(p); if (!c) break;
        const tE = new Date(p.tEntrega);
        const minDia = t.getHours() * 60 + t.getMinutes();
        const est = tramoBase(km(pos, c), minDia);
        const real = (tE - t) / 60000;
        if (est > 1 && real > 0) { const r = real / est; if (r > 0.25 && r < 5) { const b = bandaDe(minDia).id; (ratios[b] ||= []).push(r); todos.push(r); } }
        pos = c; t = new Date(tE.getTime() + db.config.minutosParada * 60000);
      }
    }
    const global = todos.length >= 3 ? mediana(todos) : 1;
    const porBanda = {};
    for (const b of BANDAS) { const r = ratios[b.id] || []; porBanda[b.id] = { n: r.length, factor: r.length >= 3 ? mediana(r) : global }; }
    return { factor: minDia => porBanda[bandaDe(minDia).id].factor, muestras: todos.length, global, porBanda };
  });
}
function tramoBase(dKm, minDia) {
  const h = Math.floor(((minDia / 60) % 24 + 24) % 24);
  const v = PERFIL_VELOCIDAD[h] * (+db.config.factorVehiculo || 1);
  return dKm / v * 60 + (dKm > 0.05 ? 3 : 0); // +3 min de parqueo/acceso
}
const tramo = (dKm, minDia) => tramoBase(dKm, minDia) * calibracion().factor(minDia);

const VENTANAS = { manana: [480, 720], tarde: [720, 1080] };
function simular(orden, inicio, origen) {
  let t = inicio, pos = origen, dist = 0, penal = 0, espera = 0; const etas = [];
  const parada = +db.config.minutosParada || 7;
  for (const s of orden) {
    const d = km(pos, s); t += tramo(d, t); dist += d;
    const v = VENTANAS[s.franja];
    if (v) { if (t < v[0]) { espera += v[0] - t; t = v[0]; } if (t > v[1]) penal += t - v[1]; }
    etas.push(t); t += parada; pos = s;
  }
  const dRet = km(pos, origen); const llegadaBodega = t + tramo(dRet, t); dist += dRet;
  return { fin: llegadaBodega, dur: llegadaBodega - inicio, dist, penal, espera, etas, ultimaEntrega: etas[etas.length - 1] || inicio };
}
const costoRuta = r => r.dur + 5 * r.penal;

function optimizarOrden(paradas, inicio, origen, rapido) {
  if (paradas.length <= 1) return paradas.slice();
  // 1) vecino más cercano, priorizando la franja de la mañana
  const resto = paradas.slice(); const ruta = []; let pos = origen;
  while (resto.length) {
    let mejor = 0, mejorC = Infinity;
    resto.forEach((s, i) => { const c = km(pos, s) + (s.franja === 'tarde' && resto.some(x => x.franja !== 'tarde') ? 50 : 0); if (c < mejorC) { mejorC = c; mejor = i; } });
    pos = resto[mejor]; ruta.push(resto.splice(mejor, 1)[0]);
  }
  if (rapido) return ruta;
  // 2) mejora local: 2-opt + reubicar una parada, hasta que no mejore
  let mejorCosto = costoRuta(simular(ruta, inicio, origen)), mejoro = true, vueltas = 0;
  while (mejoro && vueltas++ < 50) {
    mejoro = false;
    for (let i = 0; i < ruta.length - 1; i++) for (let j = i + 1; j < ruta.length; j++) {
      const cand = ruta.slice(0, i).concat(ruta.slice(i, j + 1).reverse(), ruta.slice(j + 1));
      const c = costoRuta(simular(cand, inicio, origen));
      if (c < mejorCosto - 0.01) { ruta.splice(0, ruta.length, ...cand); mejorCosto = c; mejoro = true; }
    }
    for (let i = 0; i < ruta.length; i++) for (let j = 0; j < ruta.length; j++) {
      if (i === j) continue;
      const cand = ruta.slice(); const [s] = cand.splice(i, 1); cand.splice(j, 0, s);
      const c = costoRuta(simular(cand, inicio, origen));
      if (c < mejorCosto - 0.01) { ruta.splice(0, ruta.length, ...cand); mejorCosto = c; mejoro = true; }
    }
  }
  return ruta;
}

// Reparte las paradas entre mensajeros por sectores (ángulo desde la bodega)
// para que cada uno trabaje una zona de la ciudad sin cruzarse.
function repartir(paradas, k, origen) {
  if (k <= 1) return [paradas.slice()];
  const ang = s => Math.atan2(s.lat - origen.lat, s.lng - origen.lng);
  const orden = paradas.slice().sort((a, b) => ang(a) - ang(b));
  // empezar el barrido en el mayor hueco angular
  let maxGap = -1, corte = 0;
  for (let i = 0; i < orden.length; i++) {
    const a = ang(orden[i]), b = ang(orden[(i + 1) % orden.length]) + (i + 1 === orden.length ? 2 * Math.PI : 0);
    if (b - a > maxGap) { maxGap = b - a; corte = (i + 1) % orden.length; }
  }
  const rot = orden.slice(corte).concat(orden.slice(0, corte));
  const grupos = []; const tam = Math.ceil(rot.length / k);
  for (let i = 0; i < k; i++) grupos.push(rot.slice(i * tam, (i + 1) * tam));
  return grupos.filter(g => g.length);
}

// Mueve paradas entre mensajeros mientras baje el tiempo total y no se
// desbalancee la carga (la ruta más larga pesa doble).
function mejorarReparto(grupos, origen, ini) {
  if (grupos.length < 2) return grupos;
  const dur = g => g.length ? simular(optimizarOrden(g, ini, origen, g.length > 8), ini, origen) : { dur: 0, penal: 0 };
  const obj = gs => { const ds = gs.map(dur); return sum(ds, costoRuta) + Math.max(...ds.map(costoRuta)); };
  let mejor = obj(grupos), mejoro = true, vueltas = 0;
  while (mejoro && vueltas++ < 20) {
    mejoro = false;
    for (let a = 0; a < grupos.length; a++) for (let i = 0; i < grupos[a].length; i++) for (let b = 0; b < grupos.length; b++) {
      if (a === b || grupos[a].length <= 1) continue;
      const cand = grupos.map(g => g.slice()); const [s] = cand[a].splice(i, 1); cand[b].push(s);
      const c = obj(cand);
      if (c < mejor - 0.5) { grupos = cand; mejor = c; mejoro = true; break; }
    }
    // intercambiar dos paradas entre mensajeros
    for (let a = 0; a < grupos.length; a++) for (let b = a + 1; b < grupos.length; b++)
      for (let i = 0; i < grupos[a].length; i++) for (let j = 0; j < grupos[b].length; j++) {
        const cand = grupos.map(g => g.slice()); [cand[a][i], cand[b][j]] = [cand[b][j], cand[a][i]];
        const c = obj(cand);
        if (c < mejor - 0.5) { grupos = cand; mejor = c; mejoro = true; }
      }
  }
  return grupos;
}

function planificar(pedidos, numMensajeros, inicioFijo) {
  const origen = bodegaCoord();
  if (!origen) return { error: 'Configura la ubicación de la bodega en Configuración para poder calcular rutas.' };
  const sinUbic = [], paradas = [];
  for (const p of pedidos) { const c = coordPedido(p); if (!c) sinUbic.push(p); else paradas.push({ ...c, franja: p.franja || 'cualquiera', pedido: p }); }
  const grupos = mejorarReparto(repartir(paradas, Math.max(1, Math.min(numMensajeros, paradas.length)), origen), origen, inicioFijo ?? 9 * 60);
  const candidatos = []; for (let m = 7 * 60; m <= 16 * 60; m += 30) candidatos.push(m);
  const rutas = grupos.map(g => {
    let opciones = (inicioFijo != null ? [inicioFijo] : candidatos).map(ini => {
      const orden = optimizarOrden(g, ini, origen); const sim = simular(orden, ini, origen);
      return { inicio: ini, orden, sim, costo: costoRuta(sim) };
    });
    const mejor = opciones.reduce((a, b) => b.costo < a.costo ? b : a);
    const peor = opciones.reduce((a, b) => b.costo > a.costo ? b : a);
    return { ...mejor, opciones, ahorroVsPeor: peor.sim.dur - mejor.sim.dur };
  });
  return { origen, rutas, sinUbic };
}
const hhmm = m => { m = Math.round(m); return String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
function urlGoogleMaps(origen, orden) {
  const p = s => `${s.lat.toFixed(6)},${s.lng.toFixed(6)}`;
  const tramos = []; // Google Maps acepta hasta 9 paradas intermedias por enlace
  for (let i = 0; i < orden.length; i += 9) tramos.push(orden.slice(i, i + 9));
  return tramos.map((t, i) => {
    const o = i === 0 ? origen : tramos[i - 1][tramos[i - 1].length - 1];
    const ultimo = i === tramos.length - 1;
    const dest = ultimo ? origen : t[t.length - 1];
    const wps = ultimo ? t : t.slice(0, -1);
    return `https://www.google.com/maps/dir/?api=1&origin=${p(o)}&destination=${p(dest)}&travelmode=driving` + (wps.length ? '&waypoints=' + wps.map(p).join('|') : '');
  });
}
