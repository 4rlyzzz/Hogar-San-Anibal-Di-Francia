import { test } from 'node:test';
import assert from 'node:assert/strict';
import { interpretarMezclado, partirPorInventario, categoriaDe } from '../src/logica/dictado.js';

// Higiene, Limpieza y Ropería por voz: el inventario dicho, y para quien es o a donde va
const P = (id, nombre, categoria, extra = {}) => ({ item: { id, nombre, unidad: 'unidades', ...extra }, categoria });
const productos = [
  P('a1', 'Arroz', 'Alimentos', { unidad: 'kg' }),
  P('h1', 'Jabón', 'Higiene'),
  P('h2', 'Kit de higiene', 'Higiene'),
  P('s1', 'Jabón', 'Salud'),
  P('s2', 'Paracetamol 500 mg', 'Salud', { unidad: 'tabletas' }),
  P('l1', 'Lejía', 'Limpieza', { unidad: 'botellas' }),
  P('l2', 'Trapos de limpieza', 'Limpieza'),
  P('r1', 'Polo talla M', 'Ropería', { prenda: 'polo', talla: 'M' }),
  P('r2', 'Pantalón talla 28 buzo', 'Ropería', { prenda: 'pantalon', talla: '28', detalle: 'buzo' }),
  P('r3', 'Frazada 2 plazas', 'Ropería', { prenda: 'otro', talla: '2 plazas', detalle: 'Frazada' }),
  P('m1', 'Taza Mejor Papá', 'Merchandising', { tipoMerch: 'hogar' }),
];
const listas = {
  // los de Salud y los de Tallas (con su grupo)
  ninos: ['Mateo', 'Lucía', 'Thiago', 'Mateo (Franciscos)', 'Lucía (Angelitos)', 'Bruno Quispe (Josefinos)'],
  grupos: ['Angelitos', 'Franciscos', 'Josefinos'],
  lugares: ['Cáritas'],
  compradores: [{ id: 'c1', nombre: 'Rosa Quispe' }],
};
const dictar = texto => interpretarMezclado(texto, productos, tipo => ({ ...listas, tipo }));
const nombre = r => (r.producto ? `${r.producto.categoria}:${r.producto.item.nombre}` : null);

test('categoriaDe reconoce los inventarios nuevos', () => {
  assert.equal(categoriaDe('higiene'), 'Higiene');
  assert.equal(categoriaDe('Limpieza'), 'Limpieza');
  assert.equal(categoriaDe('ropería'), 'Ropería');
  assert.equal(categoriaDe('ropa'), 'Ropería');
});

test('"a higiene" o "a salud" dice cual jabón es', () => {
  assert.deepEqual(dictar('ingreso de 3 jabones').map(r => [nombre(r), r.dudas.length]), [[null, 2]]);
  assert.equal(nombre(dictar('ingreso a higiene de 3 jabones')[0]), 'Higiene:Jabón');
  assert.equal(nombre(dictar('ingreso a salud de 3 jabones')[0]), 'Salud:Jabón');
  assert.equal(nombre(dictar('ingreso de 3 jabones de higiene y 2 kilos de arroz')[0]), 'Higiene:Jabón');
});

test('inventarios distintos en un mismo dictado', () => {
  assert.deepEqual(dictar('ingreso a higiene de 2 jabones y a limpieza de 3 lejías').map(r => [nombre(r), r.cantidad]), [
    ['Higiene:Jabón', 2], ['Limpieza:Lejía', 3],
  ]);
  assert.deepEqual(dictar('ingreso de ropa: 3 polos talla eme').map(r => [nombre(r), r.cantidad]), [['Ropería:Polo talla M', 3]]);
});

test('"de limpieza" o "de higiene" del nombre de un producto no es el inventario', () => {
  assert.deepEqual(dictar('ingreso a limpieza de 2 lejías y 5 trapos de limpieza').map(r => [nombre(r), r.cantidad]), [
    ['Limpieza:Lejía', 2], ['Limpieza:Trapos de limpieza', 5],
  ]);
  assert.equal(nombre(dictar('ingreso de 4 kits de higiene')[0]), 'Higiene:Kit de higiene');
  assert.equal(partirPorInventario('5 trapos de limpieza', productos)[0].categoria, null);
});

test('las prendas se encuentran por su talla', () => {
  assert.deepEqual(dictar('ingreso a ropería de 3 polos talla eme y 2 pantalones talla 28').map(r => [nombre(r), r.cantidad]), [
    ['Ropería:Polo talla M', 3], ['Ropería:Pantalón talla 28 buzo', 2],
  ]);
  assert.equal(nombre(dictar('ingreso de 2 frazadas de 2 plazas')[0]), 'Ropería:Frazada 2 plazas');
});

test('para quién es: uno o varios niños de la lista', () => {
  assert.deepEqual(dictar('salida de 2 polos talla M para Mateo')[0].para, ['Mateo']);
  assert.deepEqual(dictar('salida de 6 polos talla M para Mateo, Lucía y Thiago')[0].para, ['Mateo', 'Lucía', 'Thiago']);
  assert.deepEqual(dictar('salida de 20 tabletas de paracetamol 500 mg para el niño Thiago')[0].para, ['Thiago']);
  // con su grupo, si hay dos con el mismo nombre
  assert.deepEqual(dictar('salida de 2 polos talla M para Mateo de Franciscos')[0].para, ['Mateo (Franciscos)']);
  // dicho despues de una pausa
  assert.deepEqual(dictar('salida de 2 polos talla M. Para Mateo.')[0].para, ['Mateo']);
  // el nombre no queda como parte del producto
  assert.equal(nombre(dictar('ingreso de 2 polos talla M para Bruno')[0]), 'Ropería:Polo talla M');
});

test('a dónde va la ropa: grupo, lugar o ya no sirve', () => {
  const [grupo] = dictar('salida de 3 polos talla M para los Franciscos');
  assert.deepEqual([grupo.grupo, grupo.para], ['Franciscos', []]);
  assert.equal(dictar('salida de 5 polos talla M, donación a Cáritas')[0].lugar, 'Cáritas');
  const [rota] = dictar('salida de 2 polos talla M, ya no sirven, están rotos');
  assert.deepEqual([nombre(rota), rota.baja, rota.motivo], ['Ropería:Polo talla M', true, 'Rota']);
  assert.equal(dictar('salida de 2 pantalones talla 28 viejos')[0].motivo, 'Vieja o muy gastada');
});

test('lo que no es de la lista no se toma como niño', () => {
  const [r] = dictar('salida de 2 kilos de arroz para la cocina');
  assert.deepEqual([nombre(r), r.para], ['Alimentos:Arroz', []]);
});

test('en merchandising "para Rosa" sigue siendo quien compra', () => {
  const [r] = dictar('venta de 2 tazas mejor papá para Rosa Quispe');
  assert.deepEqual([nombre(r), r.comprador?.nombre, r.para], ['Merchandising:Taza Mejor Papá', 'Rosa Quispe', []]);
});

test('los niños de Tallas por voz: primer nombre, nombre corto o completo', () => {
  const ninos = ['Mateo Quispe', 'Diego Huamán', 'Samuel de la Cruz', 'Gabriel Rojas (Angelitos)', 'Gabriel Rojas (Franciscos)'];
  const para = texto => interpretarMezclado(texto, productos, tipo => ({ ...listas, ninos, tipo }))[0]?.para;
  assert.deepEqual(para('salida de 2 paracetamol para Mateo y Diego'), ['Mateo Quispe', 'Diego Huamán']);
  assert.deepEqual(para('salida de 2 paracetamol para Samuel de la Cruz'), ['Samuel de la Cruz']);
  assert.deepEqual(para('salida de 2 paracetamol para Samuel'), ['Samuel de la Cruz']);
  assert.deepEqual(para('salida de 2 paracetamol para Mateo Alejandro Quispe'), ['Mateo Quispe']);
  assert.deepEqual(para('salida de 2 paracetamol para Gabriel Rojas de Franciscos'), ['Gabriel Rojas (Franciscos)']);
});
