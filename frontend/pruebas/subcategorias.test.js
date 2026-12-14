import { test } from 'node:test';
import assert from 'node:assert/strict';
import { filtrarInventario, inventarioVacio } from '../src/logica/inventario.js';
import { filtrarHistorial, filtrosHistorialVacios, chipsHistorial, subcategoriaDeFila, subcategoriasHistorial } from '../src/logica/historial.js';
import { subcategoriasInventario, nombreSubcategoria } from '../src/logica/comunes.js';
import { producto } from './ayuda.js';

test('cada inventario con sus subcategorias (como el folleto)', () => {
  assert.deepEqual(subcategoriasInventario('Alimentos').map(([v]) => v), ['secos', 'desayunos', 'lacteos', 'conservas', 'condimentos', 'frescos']);
  assert.deepEqual(subcategoriasInventario('Higiene').map(([, t]) => t), ['Mayor frecuencia', 'Higiene corporal', 'Cuidado de la piel']);
  assert.deepEqual(subcategoriasInventario('Salud').map(([, t]) => t), ['Medicamentos', 'Farmacia']);
  assert.deepEqual(subcategoriasInventario('Limpieza'), []);
  assert.equal(nombreSubcategoria('Alimentos', 'lacteos'), 'Lácteos y huevos');
  assert.equal(nombreSubcategoria('Salud', 'secos'), '');
});

test('el inventario se filtra por subcategoria (los de antes: "sin")', () => {
  const lista = [
    producto('Arroz', { subcategoria: 'secos', cantidad: 10 }),
    producto('Leche', { subcategoria: 'lacteos', cantidad: 10 }),
    producto('Lenteja vieja', { cantidad: 10 }),
  ];
  const nombres = sub => filtrarInventario(lista, { ...inventarioVacio(), subcategoria: sub }).map(p => p.nombre);
  assert.deepEqual(nombres('Todos'), ['Arroz', 'Leche', 'Lenteja vieja']);
  assert.deepEqual(nombres('secos'), ['Arroz']);
  assert.deepEqual(nombres('sin'), ['Lenteja vieja']);
});

test('el historial se filtra por subcategoria (la del movimiento o la de su producto)', () => {
  const historial = [
    { movimiento: 'Ingreso', insumo: 'Arroz', categoria: 'Alimentos', subcategoria: 'secos', fecha: '01/12/2026 10:00' },
    { movimiento: 'Salida', insumo: 'Leche', categoria: 'Alimentos', producto_id: 'p:leche', fecha: '01/12/2026 09:00' },
    { movimiento: 'Salida', insumo: 'Paracetamol', categoria: 'Salud', subcategoria: 'farmacia', fecha: '01/12/2026 08:00' },
    { movimiento: 'Salida', insumo: 'Lenteja', categoria: 'Alimentos', fecha: '01/12/2026 07:00' },
  ];
  const estado = filtros => ({
    historial, busqueda: '', merch: [], salud: [], higiene: [],
    alimentos: [{ id: 'p:leche', nombre: 'Leche', subcategoria: 'lacteos' }, { id: 'p:lenteja', nombre: 'Lenteja' }],
    historialFiltros: { ...filtrosHistorialVacios(), ...filtros },
  });
  const insumos = f => filtrarHistorial(estado(f)).map(x => x.insumo);
  assert.deepEqual(insumos({ categoria: 'Alimentos', subcategoria: 'lacteos' }), ['Leche']);
  assert.deepEqual(insumos({ categoria: 'Alimentos', subcategoria: 'sin' }), ['Lenteja']);
  assert.deepEqual(insumos({ categoria: 'Salud', subcategoria: 'farmacia' }), ['Paracetamol']);
  assert.equal(subcategoriaDeFila(historial[1], estado({})), 'lacteos');
  assert.deepEqual(subcategoriasHistorial('Salud').map(([v]) => v), ['medicamentos', 'farmacia', 'sin']);
  assert.deepEqual(subcategoriasHistorial('Limpieza'), []);
  assert.deepEqual(chipsHistorial({ ...filtrosHistorialVacios(), categoria: 'Alimentos', subcategoria: 'lacteos' }).map(c => c.texto), ['Alimentos', 'Lácteos y huevos']);
});
