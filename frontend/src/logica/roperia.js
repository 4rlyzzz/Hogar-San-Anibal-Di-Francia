// Ropería: prendas por talla y la talla de cada residente (pestaña Tallas).
// Con las dos cosas se calcula que falta y que sobra: lo que hay que pedir en donaciones.
// Sin pantalla: igual que backend/api/categorias.py en los nombres de las prendas

export const prendas = [['polo', 'Polo'], ['pantalon', 'Pantalón'], ['calzado', 'Calzado'], ['otro', 'Otra prenda']];
const nombres = Object.fromEntries(prendas);

// las casas que hay hoy (se puede escribir otra)
export const casasSugeridas = ['Angelitos', 'Franciscos', 'Josefinos'];

// las prendas que se comparan con las tallas de cada residente
export const prendasConTalla = [['polo', 'Polos'], ['pantalon', 'Pantalones'], ['calzado', 'Calzado']];

const limpio = t => String(t ?? '').split(/\s+/).filter(Boolean).join(' ');
export const tallaNormal = t => limpio(t).toUpperCase();

// { prenda: 'polo', talla: 'm', detalle: '' } -> 'Polo talla M' (el servidor lo arma igual)
export function nombrePrenda({ prenda, talla, detalle = '' }) {
  const base = prenda === 'otro' ? limpio(detalle) : nombres[prenda];
  const extra = prenda === 'otro' ? '' : ` ${limpio(detalle)}`;
  return `${base} talla ${tallaNormal(talla)}${extra}`.trim();
}

export const unidadPrenda = prenda => (prenda === 'calzado' ? 'pares' : 'unidades');

export const tiposPantalon = ['buzo', 'jean', 'overol', 'short'];
export const tiposCalzado = ['zapatillas', 'zapatos', 'botines', 'botines de caña alta', 'sandalias'];
const tipoNormal = t => limpio(t).toLowerCase();

export const nombreConGrupo = r => (r.casa ? `${r.nombre} (${r.casa})` : r.nombre);

export function opcionesPorCasa(nombres) {
  const grupos = new Map();
  for (const n of nombres) {
    const partes = n.match(/^(.+) \((.+)\)$/);
    const casa = partes?.[2] ?? 'Sin grupo';
    if (!grupos.has(casa)) grupos.set(casa, []);
    grupos.get(casa).push([n, partes?.[1] ?? n]);
  }
  const lugar = c => (c === 'Sin grupo' ? 2 : casasSugeridas.includes(c) ? 0 : 1);
  return [...grupos]
    .sort(([a], [b]) => lugar(a) - lugar(b) || casasSugeridas.indexOf(a) - casasSugeridas.indexOf(b) || a.localeCompare(b))
    .flatMap(([casa, lista]) => [[null, casa], ...lista.sort((a, b) => a[1].localeCompare(b[1]))]);
}

// residente como lo usa la pantalla
export function residenteDesdeDoc(doc) {
  return {
    id: doc._id || doc.id,
    _rev: doc._rev,
    nombre: doc.nombre || '',
    casa: doc.casa || '',
    polo: tallaNormal(doc.polo),
    pantalon: tallaNormal(doc.pantalon),
    pantalonTipo: tipoNormal(doc.pantalonTipo),
    calzado: tallaNormal(doc.calzado),
    calzadoTipo: tipoNormal(doc.calzadoTipo),
    nota: doc.nota || '',
  };
}

// por casa y luego por nombre
export const ordenResidentes = (a, b) => a.casa.localeCompare(b.casa) || a.nombre.localeCompare(b.nombre);

// S antes que M, 28 antes que 30; lo demas por orden alfabetico
const letras = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL'];
export function ordenTallas(a, b) {
  const [ia, ib] = [letras.indexOf(a), letras.indexOf(b)];
  if (ia >= 0 && ib >= 0) return ia - ib;
  const [na, nb] = [Number.parseFloat(a), Number.parseFloat(b)];
  if (!Number.isNaN(na) && !Number.isNaN(nb)) return na - nb;
  if (ia >= 0 || !Number.isNaN(na)) return -1;
  if (ib >= 0 || !Number.isNaN(nb)) return 1;
  return a.localeCompare(b);
}

// el tipo que pide alguien y que cubre esa prenda: "overol de jean" sirve a quien usa overol
const tipoQueCubre = (detalle, pedidos) => pedidos
  .filter(t => sirve(detalle, t))
  .sort((a, b) => b.length - a.length)[0];
const sirve = (detalle, tipo) => ` ${tipoNormal(detalle)} `.includes(` ${tipo} `);

// ¿Qué falta? Por cada prenda y talla: cuantos la usan (1 por persona), cuantas hay y la diferencia.
// quien prefiere overol recibe primero un overol; si no hay, cualquiera de su talla.
// a quien no tiene tipo anotado le sirve cualquiera de su talla (primero las que no pidio nadie mas)
// residentes: los de Tallas; productos: los de Ropería (con prenda, talla, detalle y cantidad)
// -> [{ prenda, titulo, filas: [{ talla, usan, quienes, hay, diferencia, estado: 'falta'|'justo'|'sobra' }] }]
export function necesidades(residentes, productos) {
  return prendasConTalla.map(([prenda, titulo]) => {
    const tallas = new Map();
    const fila = talla => {
      if (!tallas.has(talla)) tallas.set(talla, { talla, personas: [], stock: [] });
      return tallas.get(talla);
    };
    for (const r of residentes) {
      const talla = tallaNormal(r[prenda]);
      if (!talla) continue;
      fila(talla).personas.push({ id: r.id, nombre: r.nombre, casa: r.casa || '', nota: r.nota || '', tipo: tipoNormal(r[`${prenda}Tipo`]) });
    }
    for (const p of productos) {
      const talla = tallaNormal(p.talla);
      if (p.prenda !== prenda || !talla) continue;
      const cantidad = Math.max(0, Number(p.cantidad) || 0);
      fila(talla).stock.push({ id: p.id, nombre: p.nombre || nombrePrenda(p), detalle: tipoNormal(p.detalle), cantidad });
    }
    const filas = [...tallas.values()].map(repartir).sort((a, b) => ordenTallas(a.talla, b.talla));
    return { prenda, titulo, filas };
  });
}

function repartir({ talla, personas, stock }) {
  const pedidos = [...new Set(personas.map(p => p.tipo).filter(Boolean))];
  const libres = stock.map(s => ({ ...s, quedan: s.cantidad, para: [], pedida: tipoQueCubre(s.detalle, pedidos) ?? '' }));
  const tomar = (quien, cumple) => {
    const l = libres.find(x => x.quedan > 0 && cumple(x));
    if (!l) return false;
    l.quedan--;
    l.para.push(quien.nombre);
    return true;
  };
  const quienes = personas.map(p => ({ ...p, cubierto: false, otroTipo: false }));
  for (const q of quienes.filter(x => x.tipo).sort((a, b) => b.tipo.length - a.tipo.length)) {
    q.cubierto = tomar(q, l => sirve(l.detalle, q.tipo));
  }
  for (const q of quienes.filter(x => !x.tipo)) {
    q.cubierto = tomar(q, l => !l.pedida);
  }
  for (const q of quienes.filter(x => !x.cubierto)) {
    q.cubierto = tomar(q, l => !l.pedida) || tomar(q, () => true);
    q.otroTipo = q.cubierto && Boolean(q.tipo);
  }
  const hay = stock.reduce((t, s) => t + s.cantidad, 0);
  const faltan = quienes.filter(q => !q.cubierto).length;
  const sobran = libres.reduce((t, l) => t + l.quedan, 0);
  const faltanPorTipo = {};
  for (const q of quienes) if (!q.cubierto && q.tipo) faltanPorTipo[q.tipo] = (faltanPorTipo[q.tipo] ?? 0) + 1;
  const diferencia = faltan ? -faltan : sobran;
  return {
    talla, usan: quienes.length, hay, faltan, sobran, diferencia,
    estado: faltan ? 'falta' : sobran ? 'sobra' : 'justo',
    quienes, faltanPorTipo,
    otroTipo: quienes.filter(q => q.otroTipo),
    stock: libres.map(({ id, nombre, cantidad, para }) => ({ id, nombre, cantidad, para })),
  };
}

// como se llama esa fila: "Pantalón 28"
export function nombreFila(prenda, { talla }) {
  return `${nombres[prenda]} ${talla}`;
}

export function detalleFalta(f) {
  const tipos = Object.entries(f.faltanPorTipo ?? {});
  if (!tipos.length) return '';
  if (tipos.length === 1 && tipos[0][1] === f.faltan) return tipos[0][0];
  return tipos.map(([t, n]) => `${n} ${t}`).join(', ');
}

export function notaFalta(f) {
  if (f.estado !== 'falta') {
    const otros = f.otroTipo ?? [];
    if (otros.length === 1) return `${otros[0].nombre} prefiere ${otros[0].tipo}`;
    return otros.length ? `${otros.length} prefieren otro tipo` : '';
  }
  const tipos = Object.entries(f.faltanPorTipo ?? {});
  if (!tipos.length) return '';
  if (tipos.length === 1) {
    const [tipo, n] = tipos[0];
    if (n === f.faltan) return `${n === 1 ? 'Prefiere' : 'Prefieren'} ${tipo}`;
    return `${n} ${n === 1 ? 'prefiere' : 'prefieren'} ${tipo}`;
  }
  return `Prefieren ${tipos.map(([t, n]) => `${n} ${t}`).join(', ')}`;
}

export function pedidoPorPrenda(grupos) {
  return grupos
    .map(g => {
      const items = g.filas.filter(f => f.estado === 'falta').map(f => ({ talla: f.talla, n: f.faltan, detalle: detalleFalta(f) }));
      return { prenda: g.prenda, titulo: g.titulo, total: items.reduce((t, i) => t + i.n, 0), items };
    })
    .filter(g => g.items.length);
}

const cuantos = {
  polo: n => `${n} ${n === 1 ? 'polo' : 'polos'}`,
  pantalon: n => `${n} ${n === 1 ? 'pantalón' : 'pantalones'}`,
  calzado: n => `${n} ${n === 1 ? 'par' : 'pares'} de calzado`,
};
export const textoCuantos = (prenda, n) => cuantos[prenda](n);

export const resumenPedido = pedido => pedido.map(g => textoCuantos(g.prenda, g.total)).join(' · ');

// lo que hay que pedir: "3 polos talla S", "2 pantalones talla 28 (1 overol)", "1 par de calzado talla 37 (botines de caña alta)"
export function textoPedido(grupos) {
  return pedidoPorPrenda(grupos).flatMap(g => g.items.map(i => `${textoCuantos(g.prenda, i.n)} talla ${i.talla}${i.detalle ? ` (${i.detalle})` : ''}`));
}

export function faltanPorResidente(grupos) {
  const faltan = new Map();
  for (const g of grupos) {
    for (const f of g.filas) {
      for (const q of f.quienes) {
        if (q.cubierto) continue;
        if (!faltan.has(q.id)) faltan.set(q.id, new Set());
        faltan.get(q.id).add(g.prenda);
      }
    }
  }
  return faltan;
}

// "Samuel, Bruno y 3 más"
export function textoQuienes(quienes, maximo = 3) {
  if (quienes.length <= maximo) return quienes.join(', ');
  return `${quienes.slice(0, maximo - 1).join(', ')} y ${quienes.length - maximo + 1} más`;
}
