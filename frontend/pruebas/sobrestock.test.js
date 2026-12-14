import { test } from 'node:test';
import assert from 'node:assert/strict';
import { riesgosSobrestock, calcularAlertas } from '../src/logica/alertas.js';
import { enDias, haceDias, lote, producto } from './ayuda.js';

const salida = (insumo, cantidad, dias, extra = {}) => ({ movimiento: 'Salida', categoria: 'Alimentos', insumo, cantidad, creado: haceDias(dias).toISOString(), ...extra });
const ingreso = (insumo, dias, extra = {}) => ({ ...salida(insumo, 100, dias, extra), movimiento: 'Ingreso' });
// 30 vasos que vencen en 10 dias; el producto esta en el hogar hace 40 dias
const yogur = (quedan = 30, vence = 10, extra = {}) => producto('Yogur', { minimo: 1, unidad: 'vasos', lotes: [lote(1, quedan, enDias(vence))], ...extra });
// 60 en 30 dias: 2 por dia
const dosPorDia = [salida('Yogur', 20, 2), salida('Yogur', 40, 12), ingreso('Yogur', 40)];
const riesgos = (item, historial) => riesgosSobrestock({ alimentos: [item], historial });

test('el ejemplo del manual: 30 vasos, 10 días, 2 por día, sobran 10', () => {
  const [r] = riesgos(yogur(), dosPorDia);
  assert.deepEqual([r.categoria, r.dias, r.cantidad, r.consumo, r.excedente, r.usado, r.periodo], ['Alimentos', 10, 30, 20, 10, 60, 30]);
});

test('si se alcanza a usar, no hay riesgo', () => {
  assert.deepEqual(riesgos(yogur(20), dosPorDia), []);
});

test('solo cuenta lo que salió en los últimos 30 días', () => {
  const [r] = riesgos(yogur(), [...dosPorDia, salida('Yogur', 500, 35)]);
  assert.equal(r.usado, 60);
});

test('las bajas, los ajustes y los ingresos no son consumo', () => {
  const [r] = riesgos(yogur(), [...dosPorDia, salida('Yogur', 50, 3, { motivo: 'Baja por vencimiento' }), { ...salida('Yogur', 50, 3), movimiento: 'Ajuste' }]);
  assert.equal(r.usado, 60);
});

test('no se mezcla con un producto del mismo nombre de otro inventario', () => {
  const [r] = riesgos(yogur(), [...dosPorDia, salida('Yogur', 90, 3, { categoria: 'Merchandising' })]);
  assert.equal(r.usado, 60);
});

test('cuenta las salidas de los productos que se le unieron', () => {
  const [r] = riesgos(yogur(30, 10, { unidos: ['Yogurt'] }), [...dosPorDia, salida('Yogurt', 15, 3)]);
  assert.equal(r.excedente, 5);
});

test('producto nuevo: no se calcula hasta tener 7 días, y después se divide entre los días que lleva', () => {
  assert.deepEqual(riesgos(yogur(), [salida('Yogur', 2, 1), ingreso('Yogur', 3)]), []);
  const [r] = riesgos(yogur(), [salida('Yogur', 20, 1), ingreso('Yogur', 10)]);
  assert.deepEqual([r.periodo, r.consumo, r.excedente], [10, 20, 10]);
});

test('sin salidas en 30 días, sobraría todo; sin historial no se calcula', () => {
  const [r] = riesgos(yogur(), [ingreso('Yogur', 40)]);
  assert.deepEqual([r.usado, r.consumo, r.excedente], [0, 0, 30]);
  assert.deepEqual(riesgos(yogur(), []), []);
  assert.deepEqual(riesgosSobrestock({ alimentos: [yogur()] }), []);
});

test('no avisa si vence en más de 15 días, hoy, si ya venció, si no vence o si falta stock', () => {
  const quieto = [ingreso('Yogur', 40)];
  for (const dias of [16, 0, -2]) assert.deepEqual(riesgos(yogur(30, dias), quieto), []);
  assert.equal(riesgos(yogur(30, 15), quieto).length, 1);
  assert.deepEqual(riesgos(producto('Yogur', { minimo: 1, lotes: [lote(1, 30)] }), quieto), []);
  assert.deepEqual(riesgos(yogur(30, 10, { minimo: 40 }), quieto), []);
});

test('varios lotes: se usa primero lo que vence antes y no cuenta lo que vence después', () => {
  const item = producto('Yogur', { minimo: 1, unidad: 'vasos', lotes: [lote(1, 50, enDias(60)), lote(2, 16, enDias(12)), lote(3, 4, enDias(5)), lote(4, 9, enDias(-1))] });
  assert.deepEqual(riesgos(item, dosPorDia), []);
  item.lotes[1].quedan = 30;
  const [r] = riesgos(item, dosPorDia);
  assert.deepEqual([r.dias, r.cantidad, r.consumo, r.excedente], [12, 34, 24, 10]);
});

test('kg con un decimal, lo demás entero', () => {
  const salidas = [salida('Yogur', 10, 2), ingreso('Yogur', 40)];
  assert.equal(riesgos(yogur(5, 10, { unidad: 'kg' }), salidas)[0].excedente, 1.7);
  assert.equal(riesgos(yogur(5, 10), salidas)[0].excedente, 2);
});

test('primero el que vence antes, de cualquier inventario', () => {
  const estado = {
    alimentos: [yogur()],
    salud: [producto('Jarabe', { minimo: 1, unidad: 'frascos', lotes: [lote(2, 5, enDias(4))] })],
    historial: [...dosPorDia, ingreso('Jarabe', 40, { categoria: 'Salud' })],
  };
  assert.deepEqual(riesgosSobrestock(estado).map(r => [r.item.nombre, r.categoria]), [['Jarabe', 'Salud'], ['Yogur', 'Alimentos']]);
});

test('en Alertas sale una sola fila, urgente, sin repetir "Por vencer"', () => {
  const item = yogur();
  const filas = calcularAlertas({ alimentos: [item], historial: dosPorDia });
  assert.equal(filas.length, 1);
  assert.deepEqual([filas[0].tipo, filas[0].prioridad, filas[0].categoria], ['Sobrestock', 'Alta', 'Alimentos']);
  assert.equal(filas[0].detalle, 'Vence en 10 días y sobrarían 10 vasos');
  // otro lote que vence antes si se avisa aparte
  item.lotes.push(lote(2, 3, enDias(1)));
  assert.equal(calcularAlertas({ alimentos: [item], historial: dosPorDia })[0].tipo, 'Sobrestock y Por vencer');
  // lo vencido no se pierde
  item.lotes[1].vence = enDias(-1);
  assert.equal(calcularAlertas({ alimentos: [item], historial: dosPorDia })[0].tipo, 'Vencido y Sobrestock');
});
