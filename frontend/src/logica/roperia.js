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
  .filter(t => ` ${tipoNormal(detalle)} `.includes(` ${t} `))
  .sort((a, b) => b.length - a.length)[0];

// ¿Qué falta? Por cada prenda, talla y tipo: cuantos la usan (1 por persona), cuantas hay y la diferencia.
// quien usa overol necesita un overol: un buzo de su talla no le sirve.
// a quien no tiene tipo anotado le sirve cualquiera de su talla (primero las que no pidio nadie mas)
// residentes: los de Tallas; productos: los de Ropería (con prenda, talla, detalle y cantidad)
// -> [{ prenda, titulo, filas: [{ talla, tipo, usan, quienes, hay, diferencia, estado: 'falta'|'justo'|'sobra' }] }]
export function necesidades(residentes, productos) {
  return prendasConTalla.map(([prenda, titulo]) => {
    const tallas = new Map();
    const fila = (talla, tipo) => {
      if (!tallas.has(talla)) tallas.set(talla, new Map());
      const tipos = tallas.get(talla);
      if (!tipos.has(tipo)) tipos.set(tipo, { talla, tipo, usan: 0, quienes: [], hay: 0 });
      return tipos.get(tipo);
    };
    for (const r of residentes) {
      const talla = tallaNormal(r[prenda]);
      if (!talla) continue;
      const f = fila(talla, tipoNormal(r[`${prenda}Tipo`]));
      f.usan++;
      f.quienes.push(r.nombre);
    }
    for (const p of productos) {
      const talla = tallaNormal(p.talla);
      const cantidad = Math.max(0, Number(p.cantidad) || 0);
      if (p.prenda !== prenda || !talla) continue;
      const pedidos = [...(tallas.get(talla)?.values() ?? [])].filter(f => f.usan && f.tipo).map(f => f.tipo);
      fila(talla, tipoQueCubre(p.detalle, pedidos) ?? tipoNormal(p.detalle)).hay += cantidad;
    }
    for (const tipos of tallas.values()) {
      const cualquiera = tipos.get('');
      if (!cualquiera?.usan) continue;
      const otras = [...tipos.values()].filter(f => f !== cualquiera);
      // lo que nadie pidio por su tipo queda todo aqui; de lo demas, solo lo que sobra y hace falta
      for (const f of otras.filter(o => !o.usan)) {
        cualquiera.hay += f.hay;
        tipos.delete(f.tipo);
      }
      for (const f of otras.filter(o => o.usan)) {
        const pasan = Math.max(0, Math.min(f.hay - f.usan, cualquiera.usan - cualquiera.hay));
        f.hay -= pasan;
        cualquiera.hay += pasan;
      }
    }
    const filas = [...tallas.values()].flatMap(tipos => [...tipos.values()])
      .map(f => {
        const diferencia = f.hay - f.usan;
        return { ...f, diferencia, estado: diferencia < 0 ? 'falta' : diferencia === 0 ? 'justo' : 'sobra' };
      })
      // juntas las de cada tipo: Pantalón 28, 30, 32 y despues Overol 28
      .sort((a, b) => a.tipo.localeCompare(b.tipo) || ordenTallas(a.talla, b.talla));
    return { prenda, titulo, filas };
  });
}

// como se llama esa fila: "Overol 28" si es de un tipo, "Pantalón 28" si sirve cualquiera
export function nombreFila(prenda, { tipo, talla }) {
  const nombre = tipo || nombres[prenda];
  return `${nombre.charAt(0).toUpperCase()}${nombre.slice(1)} ${talla}`;
}

const plurales = { buzo: 'buzos', jean: 'jeans', overol: 'overoles', short: 'shorts' };

// lo que hay que pedir: "3 polos talla S", "2 overoles talla 28", "1 par de botines talla 37"
export function textoPedido(grupos) {
  const nombre = { polo: ['polo', 'polos'], pantalon: ['pantalón', 'pantalones'] };
  return grupos.flatMap(g => g.filas.filter(f => f.estado === 'falta').map(f => {
    const n = -f.diferencia;
    if (g.prenda === 'calzado') return `${n} ${n === 1 ? 'par' : 'pares'} de ${f.tipo || 'calzado'} talla ${f.talla}`;
    if (plurales[f.tipo]) return `${n} ${n === 1 ? f.tipo : plurales[f.tipo]} talla ${f.talla}`;
    // un tipo escrito a mano ("de tela gruesa") va aparte
    return `${n} ${nombre[g.prenda][n === 1 ? 0 : 1]} talla ${f.talla}${f.tipo ? ` (${f.tipo})` : ''}`;
  }));
}

// "Samuel, Bruno y 3 más"
export function textoQuienes(quienes, maximo = 3) {
  if (quienes.length <= maximo) return quienes.join(', ');
  return `${quienes.slice(0, maximo - 1).join(', ')} y ${quienes.length - maximo + 1} más`;
}
