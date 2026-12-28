// que alertas ve primero cada area
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { areaDeAlertas } from '../src/logica/alertas.js';

const de = (...categorias) => categorias.map(categoria => ({ categoria }));

test('cada area ve primero las alertas de su inventario', () => {
  const todas = de('Alimentos', 'Salud', 'Higiene', 'Limpieza', 'Ropería', 'Merchandising');
  for (const [area, suya] of [['Medicina', 'Salud'], ['Salud', 'Salud'], ['Cocina', 'Alimentos'], ['Limpieza', 'Limpieza'], ['roperia', 'Ropería'], ['Merch', 'Merchandising'], ['Merchandising', 'Merchandising']]) {
    assert.equal(areaDeAlertas(area, todas), suya, area);
  }
});

test('salen todas si el area no tiene inventario o no hay nada pendiente en el suyo', () => {
  assert.equal(areaDeAlertas('Medicina', de('Alimentos')), 'Todas');
  assert.equal(areaDeAlertas('Medicina', []), 'Todas');
  for (const area of ['Dirección', 'Secretaría', '', undefined]) assert.equal(areaDeAlertas(area, de('Salud')), 'Todas');
});
