import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  nombrePrenda, unidadPrenda, ordenTallas, necesidades, textoPedido, residenteDesdeDoc, nombreConGrupo, textoQuienes, nombreFila,
  notaFalta, pedidoPorPrenda, resumenPedido, faltanPorResidente, opcionesPorCasa,
} from '../src/logica/roperia.js';
import { categoriaDeBase, colorCategoria, inventarioDe, textoPresentacion } from '../src/logica/comunes.js';

test('nombre de la prenda (igual que el servidor)', () => {
  assert.equal(nombrePrenda({ prenda: 'polo', talla: 'm' }), 'Polo talla M');
  assert.equal(nombrePrenda({ prenda: 'pantalon', talla: '28', detalle: 'buzo' }), 'Pantalón talla 28 buzo');
  assert.equal(nombrePrenda({ prenda: 'otro', talla: 'L', detalle: 'Casaca' }), 'Casaca talla L');
  assert.equal(unidadPrenda('calzado'), 'pares');
  assert.equal(unidadPrenda('polo'), 'unidades');
  assert.equal(textoPresentacion({ prenda: 'pantalon', talla: '28', detalle: 'buzo' }), 'Talla 28 · buzo');
});

test('las tallas se ordenan como se usan', () => {
  assert.deepEqual(['L', 'S', 'XL', 'M'].sort(ordenTallas), ['S', 'M', 'L', 'XL']);
  assert.deepEqual(['40', '28', '32'].sort(ordenTallas), ['28', '32', '40']);
});

test('¿qué falta? compara las tallas de cada uno con lo que hay', () => {
  const residentes = [
    { nombre: 'Ana', polo: 'S', pantalon: '28', calzado: '' },
    { nombre: 'Beto', polo: 's', pantalon: '30', calzado: '40' },
    { nombre: 'Caro', polo: 'M', pantalon: '30', calzado: '40' },
  ].map(residenteDesdeDoc);
  const productos = [
    { prenda: 'polo', talla: 'S', cantidad: 1 },
    { prenda: 'polo', talla: 'M', cantidad: 3 },
    // dos productos de la misma talla (con y sin detalle) se suman
    { prenda: 'pantalon', talla: '30', cantidad: 1 },
    { prenda: 'pantalon', talla: '30', detalle: 'buzo', cantidad: 1 },
    { prenda: 'calzado', talla: '42', cantidad: 2 },
  ];
  const [polos, pantalones, calzado] = necesidades(residentes, productos);

  assert.deepEqual(polos.filas.map(f => [f.talla, f.usan, f.hay, f.estado]), [['S', 2, 1, 'falta'], ['M', 1, 3, 'sobra']]);
  assert.deepEqual(polos.filas[0].quienes.map(q => q.nombre), ['Ana', 'Beto']);
  assert.deepEqual(pantalones.filas.map(f => [f.talla, f.estado]), [['28', 'falta'], ['30', 'justo']]);
  // calzado vacio = no requiere; la talla que nadie usa aparece como que sobra
  assert.deepEqual(calzado.filas.map(f => [f.talla, f.usan, f.hay, f.estado]), [['40', 2, 0, 'falta'], ['42', 0, 2, 'sobra']]);

  assert.deepEqual(textoPedido([polos, pantalones, calzado]), ['1 polo talla S', '1 pantalón talla 28', '2 pares de calzado talla 40']);
});

test('cada inventario se lee bien de la base', () => {
  assert.equal(categoriaDeBase('higiene'), 'Higiene');
  assert.equal(categoriaDeBase('roperia'), 'Ropería');
  assert.equal(categoriaDeBase('Ropería'), 'Ropería');
  assert.equal(categoriaDeBase('medicinas'), 'Salud');
  assert.equal(categoriaDeBase('merchandising'), 'Merchandising');
  // lo desconocido o vacio sigue yendo a Alimentos (como antes)
  assert.equal(categoriaDeBase(''), 'Alimentos');
  assert.equal(inventarioDe('Limpieza').lista, 'limpieza');
  assert.equal(colorCategoria('Ropería'), 'rosa');
});

test('una fila por talla: el tipo es una preferencia, si no hay se le da otro de su talla', () => {
  const residentes = [
    { id: 'a', nombre: 'Ana', pantalon: '28', pantalonTipo: 'Buzo' },
    { id: 'b', nombre: 'Beto', pantalon: '28', pantalonTipo: 'buzo', calzado: '36', calzadoTipo: 'botines de caña alta' },
    { id: 'c', nombre: 'Caro', pantalon: '28', pantalonTipo: 'overol', calzado: '40' },
  ].map(residenteDesdeDoc);
  const productos = [
    { prenda: 'pantalon', talla: '28', detalle: 'Buzo', cantidad: 3, nombre: 'Pantalón talla 28 Buzo' },
    { prenda: 'calzado', talla: '40', detalle: 'zapatillas', cantidad: 1 },
    { prenda: 'calzado', talla: '36', detalle: 'zapatillas', cantidad: 1 },
  ];
  const [, pantalones, calzado] = necesidades(residentes, productos);
  const [p28] = pantalones.filas;
  assert.deepEqual([p28.talla, p28.usan, p28.hay, p28.faltan, p28.estado], ['28', 3, 3, 0, 'justo']);
  assert.deepEqual(p28.quienes.map(q => [q.nombre, q.tipo, q.cubierto, q.otroTipo]), [['Ana', 'buzo', true, false], ['Beto', 'buzo', true, false], ['Caro', 'overol', true, true]]);
  assert.deepEqual(p28.stock, [{ id: undefined, nombre: 'Pantalón talla 28 Buzo', cantidad: 3, para: ['Ana', 'Beto', 'Caro'] }]);
  assert.equal(notaFalta(p28), 'Caro prefiere overol');
  assert.equal(nombreFila('pantalon', p28), 'Pantalón 28');

  assert.deepEqual(calzado.filas.map(f => [f.talla, f.usan, f.hay, f.estado]), [['36', 1, 1, 'justo'], ['40', 1, 1, 'justo']]);
  assert.equal(notaFalta(calzado.filas[0]), 'Beto prefiere botines de caña alta');
  assert.deepEqual(textoPedido([pantalones, calzado]), []);
  assert.deepEqual([...faltanPorResidente([pantalones, calzado])], []);
});

test('sin nada de su talla: falta, con su preferencia anotada', () => {
  const residentes = [
    { id: 'c', nombre: 'Caro', pantalon: '28', pantalonTipo: 'overol' },
    { id: 'd', nombre: 'Dani', pantalon: '28', pantalonTipo: 'overol' },
    { id: 'e', nombre: 'Eva', pantalon: '28' },
  ].map(residenteDesdeDoc);
  const [, pantalones] = necesidades(residentes, []);
  const [f] = pantalones.filas;
  assert.deepEqual([f.faltan, f.faltanPorTipo], [3, { overol: 2 }]);
  assert.equal(notaFalta(f), '2 prefieren overol');
  assert.deepEqual(textoPedido([pantalones]), ['3 pantalones talla 28 (2 overol)']);
  assert.deepEqual([...faltanPorResidente([pantalones]).keys()], ['c', 'd', 'e']);
  const [, solo] = necesidades(residentes.slice(0, 1), []);
  assert.equal(notaFalta(solo.filas[0]), 'Prefiere overol');
});

test('lo que sobra de un tipo cubre a quien no tiene tipo, sin quitarle a quien lo pidio', () => {
  const residentes = [
    { nombre: 'Ana', pantalon: '30', pantalonTipo: 'buzo' },
    { nombre: 'Beto', pantalon: '30' },
    { nombre: 'Caro', pantalon: '30' },
  ].map(residenteDesdeDoc);
  const fila = hay => necesidades(residentes, [{ prenda: 'pantalon', talla: '30', detalle: 'buzo azul', cantidad: hay }])[1].filas[0];
  const cubiertos = hay => fila(hay).quienes.filter(q => q.cubierto).map(q => q.nombre);
  assert.deepEqual(cubiertos(1), ['Ana']);
  assert.deepEqual(cubiertos(2), ['Ana', 'Beto']);
  assert.deepEqual([fila(5).estado, fila(5).sobran], ['sobra', 2]);
  assert.equal(notaFalta(fila(1)), '');
});

test('primero lo que nadie pidio para quien no tiene tipo', () => {
  const residentes = [
    { nombre: 'Ana', pantalon: '28' },
    { nombre: 'Caro', pantalon: '28', pantalonTipo: 'overol' },
  ].map(residenteDesdeDoc);
  const [, pantalones] = necesidades(residentes, [
    { prenda: 'pantalon', talla: '28', detalle: 'overol', cantidad: 1 },
    { prenda: 'pantalon', talla: '28', detalle: 'jean', cantidad: 1 },
  ]);
  assert.deepEqual(pantalones.filas[0].quienes.map(q => q.cubierto), [true, true]);
  assert.deepEqual(pantalones.filas[0].stock.map(s => s.para), [['Caro'], ['Ana']]);
});

test('lo que hay que pedir, por prenda', () => {
  const residentes = [
    { nombre: 'Mateo', polo: 'S', pantalon: '28', pantalonTipo: 'buzo' },
    { nombre: 'Bruno', polo: 'S', pantalon: '28' },
    { nombre: 'Samuel', polo: 'M', pantalon: '28', pantalonTipo: 'overol', calzado: '37', calzadoTipo: 'botines de caña alta' },
    { nombre: 'Diego', calzado: '40' },
  ].map(residenteDesdeDoc);
  const grupos = necesidades(residentes, [{ prenda: 'pantalon', talla: '28', detalle: 'buzo', cantidad: 1 }, { prenda: 'polo', talla: 'S', cantidad: 1 }]);
  const pedido = pedidoPorPrenda(grupos);
  assert.deepEqual(pedido.map(g => [g.prenda, g.total]), [['polo', 2], ['pantalon', 2], ['calzado', 2]]);
  assert.deepEqual(pedido[1].items, [{ talla: '28', n: 2, detalle: '1 overol' }]);
  assert.equal(notaFalta(grupos[1].filas[0]), '1 prefiere overol');
  assert.equal(resumenPedido(pedido), '2 polos · 2 pantalones · 2 pares de calzado');
  assert.deepEqual(textoPedido(grupos), [
    '1 polo talla S', '1 polo talla M', '2 pantalones talla 28 (1 overol)', '1 par de calzado talla 37 (botines de caña alta)', '1 par de calzado talla 40',
  ]);
});

test('a quienes les falta, sin llenar la pantalla', () => {
  assert.equal(textoQuienes(['Ana', 'Beto', 'Caro']), 'Ana, Beto, Caro');
  assert.equal(textoQuienes(['Ana', 'Beto', 'Caro', 'Dani', 'Eva']), 'Ana, Beto y 3 más');
});

test('en "para quién" de Ropería va el grupo (puede haber dos Gabriel)', () => {
  assert.equal(nombreConGrupo({ nombre: 'Gabriel', casa: 'Franciscos' }), 'Gabriel (Franciscos)');
  assert.equal(nombreConGrupo({ nombre: 'Gabriel', casa: '' }), 'Gabriel');
});

test('lista de niños agrupada por casa', () => {
  const nombres = ['Mateo (Angelitos)', 'Bruno (Franciscos)', 'Andrés (Franciscos)', 'Pepe', 'Luis (Nazarenos)', 'Diego (Angelitos)'];
  assert.deepEqual(opcionesPorCasa(nombres), [
    [null, 'Angelitos'], ['Diego (Angelitos)', 'Diego'], ['Mateo (Angelitos)', 'Mateo'],
    [null, 'Franciscos'], ['Andrés (Franciscos)', 'Andrés'], ['Bruno (Franciscos)', 'Bruno'],
    [null, 'Nazarenos'], ['Luis (Nazarenos)', 'Luis'],
    [null, 'Sin grupo'], ['Pepe', 'Pepe'],
  ]);
});
