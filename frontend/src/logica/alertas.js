import { diasHasta, inventarios, momento, disponible } from './comunes.js';
import { lotesCon, lotesVencidos, cantidadVencida, estaVencido, diasDesde } from './lotes.js';

// ---------- sobrestock ----------
// lo que va a vencer sin usarse, al ritmo con el que sale el producto
export const diasConsumo = 30; // el ritmo se mira en los ultimos 30 dias
const diasMinimos = 7; // con menos dias de datos no se puede saber el ritmo
const diasAviso = 15; // solo lotes que vencen en 15 dias o menos

// kg y litros con un decimal; lo demas (latas, unidades, tabletas) entero
const redondear = (n, unidad) => (['kg', 'L'].includes(unidad) ? Math.round(n * 10) / 10 : Math.round(n));

// movimientos por producto, para no recorrer todo el historial con cada uno
function agrupar(historial) {
  const grupos = new Map();
  for (const fila of historial) {
    const clave = `${fila.categoria}|${fila.insumo}`;
    if (!grupos.has(clave)) grupos.set(clave, []);
    grupos.get(clave).push(fila);
  }
  return grupos;
}

// { usado, periodo }: cuanto salio en los ultimos dias; null si todavia no hay datos para saberlo
function consumoReciente(item, movimientos) {
  const edades = [...movimientos.map(f => diasDesde(momento(f))), ...(item.lotes || []).map(l => diasDesde(l.ingreso))].filter(Number.isFinite);
  const antiguedad = Math.max(0, ...edades);
  if (antiguedad < diasMinimos) return null;

  // las bajas (vencido, dañado) tambien son salidas, pero llevan motivo: no son consumo
  const usado = movimientos
    .filter(f => f.movimiento === 'Salida' && !f.motivo && diasDesde(momento(f)) < diasConsumo)
    .reduce((suma, f) => suma + f.cantidad, 0);
  return { usado: redondear(usado, item.unidad), periodo: Math.min(diasConsumo, antiguedad), ritmo: usado / Math.min(diasConsumo, antiguedad) };
}

function riesgoDe(item, categoria, grupos) {
  // si falta stock no sobra nada: ahi ya avisa "Stock bajo"
  if (disponible(item) < item.minimo) return null;
  const lotes = lotesCon(item)
    .filter(l => l.vence && diasHasta(l.vence) > 0 && diasHasta(l.vence) <= diasAviso)
    .sort((a, b) => a.vence.localeCompare(b.vence));
  if (!lotes.length) return null;

  const movimientos = [...new Set([item.nombre, ...(item.unidos || [])])].flatMap(nombre => grupos.get(`${categoria}|${nombre}`) ?? []);
  const reciente = consumoReciente(item, movimientos);
  if (!reciente) return null;

  // se usa primero lo que vence antes: se suma lote por lote y queda la fecha en la que mas sobra
  let peor = null;
  let cantidad = 0;
  for (const { vence, quedan } of lotes) {
    cantidad += quedan;
    const dias = diasHasta(vence);
    const sobra = cantidad - reciente.ritmo * dias;
    if (sobra > (peor?.sobra ?? 0)) peor = { vence, dias, cantidad, sobra };
  }
  const total = peor && redondear(peor.cantidad, item.unidad);
  const excedente = peor ? Math.min(total, redondear(peor.sobra, item.unidad)) : 0;
  if (excedente <= 0) return null;
  return {
    item, categoria, vence: peor.vence, dias: peor.dias, cantidad: total, excedente,
    consumo: redondear(total - excedente, item.unidad), usado: reciente.usado, periodo: reciente.periodo,
  };
}

// productos en riesgo, primero el que vence antes (y si empatan, al que le sobra mas parte)
// sin historial (no cargo todavia) no se calcula: pareceria que nada se usa
export function riesgosSobrestock(estado) {
  if (!estado.historial?.length) return [];
  const grupos = agrupar(estado.historial);
  return inventarios
    .flatMap(({ categoria, lista }) => (estado[lista] ?? []).map(item => riesgoDe(item, categoria, grupos)))
    .filter(Boolean)
    .sort((a, b) => a.dias - b.dias || b.excedente / b.cantidad - a.excedente / a.cantidad);
}

// color y orden de cada prioridad
export const coloresPrioridad = { Alta: 'rojo', Media: 'naranja', Baja: 'azul' };
export const orden = Object.keys(coloresPrioridad);
export const grupos = { Alta: 'Urgente', Media: 'Pronto', Baja: 'Para revisar' };

// de la mas grave a la menos
const tipos = ['Vencido', 'Sobrestock', 'Por vencer', 'Stock bajo', 'Cerca del mínimo'];

const dias = n => `${n} ${n === 1 ? 'día' : 'días'}`;

// problemas de un producto: vencido, por vencer y stock
// el stock se cuenta sin lo vencido
// riesgo: el de sobrestock de ese producto, si tiene
export function problemasDe(item, riesgo = null) {
  const u = item.unidad;
  const vencidos = lotesVencidos(item);
  const vencida = cantidadVencida(item);
  const problemas = [];

  if (vencidos.length) {
    const masViejo = Math.max(...vencidos.map(l => -diasHasta(l.vence)));
    const cuanto = vencida >= item.cantidad ? `Todo (${vencida} ${u})` : `${vencida} ${u}`;
    problemas.push({ tipo: 'Vencido', detalle: `${cuanto} venció hace ${dias(masViejo)}`, corto: `${cuanto}, hace ${dias(masViejo)}`, prioridad: 'Alta' });
    if (vencida >= item.cantidad) return problemas;
  }

  if (riesgo) {
    const sobran = `sobrarían ${riesgo.excedente} ${u}`;
    problemas.push({ tipo: 'Sobrestock', detalle: `Vence en ${dias(riesgo.dias)} y ${sobran}`, corto: `${sobran} en ${dias(riesgo.dias)}`, prioridad: 'Alta' });
  }

  // proximo lote en vencer (si es el mismo del sobrestock, ya esta dicho)
  const proximo = lotesCon(item)
    .filter(l => l.vence && !estaVencido(l))
    .sort((a, b) => a.vence.localeCompare(b.vence))[0];
  const vence = proximo ? diasHasta(proximo.vence) : null;
  if (vence !== null && vence <= 15 && proximo.vence !== riesgo?.vence) {
    const cuando = vence === 0 ? 'vence hoy' : `vence en ${dias(vence)}`;
    const cuanto = proximo.quedan === item.cantidad ? 'Todo' : `${proximo.quedan} ${u}`;
    const enCuanto = vence === 0 ? 'hoy' : `en ${dias(vence)}`;
    problemas.push({ tipo: 'Por vencer', detalle: `${cuanto} ${cuando}`, corto: `${cuanto} ${enCuanto}`, prioridad: vence <= 3 ? 'Alta' : 'Media' });
  }

  // cerca del minimo: hasta 20% sobre el minimo
  const sirve = disponible(item);
  const quedan = `Quedan ${sirve} ${u}${vencida ? ' que sirven' : ''} · mín. ${item.minimo}`;
  const deMinimo = `${sirve} de ${item.minimo} ${u}`;
  if (sirve < item.minimo) {
    problemas.push({ tipo: 'Stock bajo', detalle: quedan, corto: deMinimo, prioridad: 'Alta' });
  } else if (sirve <= item.minimo * 1.2 && !riesgo) {
    problemas.push({ tipo: 'Cerca del mínimo', detalle: quedan, corto: deMinimo, prioridad: 'Baja' });
  }
  return problemas;
}

// una fila por producto, con la prioridad mas alta
function alertasDe(lista, categoria, riesgos) {
  return lista.flatMap(item => {
    const problemas = problemasDe(item, riesgos.get(item));
    if (problemas.length === 0) return [];
    return [{
      item,
      categoria,
      tipo: problemas.map(p => p.tipo).join(', ').replace(/, ([^,]*)$/, ' y $1'),
      detalle: problemas.map(p => p.detalle).join(' · '),
      prioridad: orden.find(o => problemas.some(p => p.prioridad === o)),
      problemas,
    }];
  });
}

// todas las alertas ordenadas por prioridad
export function calcularAlertas(estado) {
  const riesgos = new Map(riesgosSobrestock(estado).map(r => [r.item, r]));
  return inventarios.flatMap(({ categoria, lista }) => alertasDe(estado[lista] ?? [], categoria, riesgos)).sort(porPrioridad);
}

// las areas que no se llaman igual que su inventario
const otrosNombres = { medicina: 'Salud', enfermeria: 'Salud', cocina: 'Alimentos', merch: 'Merchandising' };
const comparable = t => String(t ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();

// las alertas que ve primero cada area; 'Todas' si no tiene inventario o no hay nada pendiente en el suyo
export function areaDeAlertas(areaCuenta, alertas) {
  const suya = comparable(areaCuenta);
  const categoria = otrosNombres[suya] ?? inventarios.find(i => comparable(i.categoria) === suya)?.categoria;
  return alertas.some(a => a.categoria === categoria) ? categoria : 'Todas';
}

const rangoTipo = f => tipos.findIndex(t => f.tipo.startsWith(t));
const porPrioridad = (a, b) => orden.indexOf(a.prioridad) - orden.indexOf(b.prioridad) || rangoTipo(a) - rangoTipo(b);
