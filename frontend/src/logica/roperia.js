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

export function textoTalla(talla, tipo) {
  return [talla, talla && tipo].filter(Boolean).join(' · ');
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

// ¿Qué falta? Por cada prenda y talla: cuantos la usan (1 por persona), cuantas hay y la diferencia.
// residentes: los de Tallas; productos: los de Ropería (con prenda, talla y cantidad)
// -> [{ prenda, titulo, filas: [{ talla, usan, quienes, hay, diferencia, estado: 'falta'|'justo'|'sobra' }] }]
export function necesidades(residentes, productos) {
  return prendasConTalla.map(([prenda, titulo]) => {
    const tallas = new Map();
    const fila = talla => {
      if (!tallas.has(talla)) tallas.set(talla, { talla, usan: 0, quienes: [], tipos: {}, hay: 0 });
      return tallas.get(talla);
    };
    for (const r of residentes) {
      const talla = tallaNormal(r[prenda]);
      if (!talla) continue;
      const f = fila(talla);
      f.usan++;
      const tipo = tipoNormal(r[`${prenda}Tipo`]);
      f.quienes.push(tipo ? `${r.nombre} (${tipo})` : r.nombre);
      if (tipo) f.tipos[tipo] = (f.tipos[tipo] ?? 0) + 1;
    }
    for (const p of productos) {
      if (p.prenda !== prenda || !tallaNormal(p.talla)) continue;
      fila(tallaNormal(p.talla)).hay += Math.max(0, Number(p.cantidad) || 0);
    }
    const filas = [...tallas.values()]
      .map(f => {
        const diferencia = f.hay - f.usan;
        return { ...f, diferencia, estado: diferencia < 0 ? 'falta' : diferencia === 0 ? 'justo' : 'sobra' };
      })
      .sort((a, b) => ordenTallas(a.talla, b.talla));
    return { prenda, titulo, filas };
  });
}

export function textoTipos(tipos) {
  const lista = Object.entries(tipos ?? {}).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  if (lista.length === 1) return lista[0][0];
  const partes = lista.map(([t, n]) => `${n} ${t}`);
  return partes.length ? `${partes.slice(0, -1).join(', ')} y ${partes.at(-1)}` : '';
}

// lo que hay que pedir: "3 polos talla S, 2 pares de calzado talla 42"
export function textoPedido(grupos) {
  const nombre = { polo: ['polo', 'polos'], pantalon: ['pantalón', 'pantalones'], calzado: ['par de calzado', 'pares de calzado'] };
  return grupos.flatMap(g => g.filas.filter(f => f.estado === 'falta').map(f => {
    const n = -f.diferencia;
    const tipos = textoTipos(f.tipos);
    return `${n} ${nombre[g.prenda][n === 1 ? 0 : 1]} talla ${f.talla}${tipos ? ` (${tipos})` : ''}`;
  }));
}
