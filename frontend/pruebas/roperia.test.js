import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nombrePrenda, unidadPrenda, ordenTallas, necesidades, textoPedido, residenteDesdeDoc, nombreConGrupo, textoQuienes, nombreFila } from '../src/logica/roperia.js';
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

test('quien usa overol necesita un overol: un buzo de su talla no cuenta', () => {
  const residentes = [
    { nombre: 'Ana', pantalon: '28', pantalonTipo: 'Buzo' },
    { nombre: 'Beto', pantalon: '28', pantalonTipo: 'buzo', calzado: '36', calzadoTipo: 'botines de caña alta' },
    { nombre: 'Caro', pantalon: '28', pantalonTipo: 'overol', calzado: '40' },
  ].map(residenteDesdeDoc);
  const productos = [
    { prenda: 'pantalon', talla: '28', detalle: 'Buzo', cantidad: 3 },
    { prenda: 'calzado', talla: '40', detalle: 'zapatillas', cantidad: 1 },
  ];
  const [, pantalones, calzado] = necesidades(residentes, productos);
  assert.deepEqual(pantalones.filas.map(f => [f.talla, f.tipo, f.usan, f.hay, f.estado]), [['28', 'buzo', 2, 3, 'sobra'], ['28', 'overol', 1, 0, 'falta']]);
  assert.deepEqual(pantalones.filas[1].quienes, ['Caro']);
  // sin tipo anotado le sirve cualquier calzado de su talla
  assert.deepEqual(calzado.filas.map(f => [f.talla, f.tipo, f.estado]), [['40', '', 'justo'], ['36', 'botines de caña alta', 'falta']]);
  assert.deepEqual(textoPedido([pantalones, calzado]), ['1 overol talla 28', '1 par de botines de caña alta talla 36']);
  assert.equal(nombreFila('pantalon', pantalones.filas[1]), 'Overol 28');
  assert.equal(nombreFila('calzado', calzado.filas[0]), 'Calzado 40');
  // escrito a mano: no se inventa el plural
  assert.deepEqual(textoPedido([{ prenda: 'pantalon', filas: [{ talla: '30', tipo: 'de tela gruesa', diferencia: -2, estado: 'falta' }] }]), ['2 pantalones talla 30 (de tela gruesa)']);
});

test('lo que sobra de un tipo cubre a quien no tiene tipo, sin quitarle a quien lo pidio', () => {
  const residentes = [
    { nombre: 'Ana', pantalon: '30', pantalonTipo: 'buzo' },
    { nombre: 'Beto', pantalon: '30' },
    { nombre: 'Caro', pantalon: '30' },
  ].map(residenteDesdeDoc);
  const filas = hay => necesidades(residentes, [{ prenda: 'pantalon', talla: '30', detalle: 'buzo azul', cantidad: hay }])[1].filas.map(f => [f.tipo, f.usan, f.hay]);
  assert.deepEqual(filas(1), [['', 2, 0], ['buzo', 1, 1]]);
  assert.deepEqual(filas(2), [['', 2, 1], ['buzo', 1, 1]]);
  assert.deepEqual(filas(5), [['', 2, 2], ['buzo', 1, 3]]);
});

test('a quienes les falta, sin llenar la pantalla', () => {
  assert.equal(textoQuienes(['Ana', 'Beto', 'Caro']), 'Ana, Beto, Caro');
  assert.equal(textoQuienes(['Ana', 'Beto', 'Caro', 'Dani', 'Eva']), 'Ana, Beto y 3 más');
});

test('en "para quién" de Ropería va el grupo (puede haber dos Gabriel)', () => {
  assert.equal(nombreConGrupo({ nombre: 'Gabriel', casa: 'Franciscos' }), 'Gabriel (Franciscos)');
  assert.equal(nombreConGrupo({ nombre: 'Gabriel', casa: '' }), 'Gabriel');
});
