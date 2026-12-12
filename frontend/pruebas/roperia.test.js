import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nombrePrenda, unidadPrenda, ordenTallas, necesidades, textoPedido, residenteDesdeDoc, nombreConGrupo, textoTalla, textoTipos } from '../src/logica/roperia.js';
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
  assert.deepEqual(polos.filas[0].quienes, ['Ana', 'Beto']);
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

test('tipo de pantalón y calzado: en la lista para pedir', () => {
  const residentes = [
    { nombre: 'Ana', casa: 'Angelitos', polo: 'S', pantalon: '28', pantalonTipo: 'Buzo', calzado: '' },
    { nombre: 'Beto', casa: 'Angelitos', polo: 'S', pantalon: '28', pantalonTipo: 'buzo', calzado: '36', calzadoTipo: 'botines de caña alta' },
    { nombre: 'Caro', casa: 'Franciscos', polo: 'S', pantalon: '28', pantalonTipo: 'overol', calzado: '40' },
  ].map(residenteDesdeDoc);
  const [, pantalones, calzado] = necesidades(residentes, []);
  assert.deepEqual(pantalones.filas[0].tipos, { buzo: 2, overol: 1 });
  assert.deepEqual(pantalones.filas[0].quienes, ['Ana (buzo)', 'Beto (buzo)', 'Caro (overol)']);
  assert.equal(textoTipos({ buzo: 2, overol: 1 }), '2 buzo y 1 overol');
  assert.deepEqual(textoPedido([pantalones, calzado]), [
    '3 pantalones talla 28 (2 buzo y 1 overol)', '1 par de calzado talla 36 (botines de caña alta)', '1 par de calzado talla 40',
  ]);
  assert.equal(textoTalla('28', 'buzo'), '28 · buzo');
  assert.equal(textoTalla('', 'buzo'), '');
});

test('en "para quién" de Ropería va el grupo (puede haber dos Gabriel)', () => {
  assert.equal(nombreConGrupo({ nombre: 'Gabriel', casa: 'Franciscos' }), 'Gabriel (Franciscos)');
  assert.equal(nombreConGrupo({ nombre: 'Gabriel', casa: '' }), 'Gabriel');
});
