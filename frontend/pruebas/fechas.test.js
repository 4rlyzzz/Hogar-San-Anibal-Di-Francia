// fechas de los campos y del calendario
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { conBarras, isoDeTexto, semanasDelMes, textoDeIso } from '../src/logica/fechas.js';
import { limitesVencimiento, vencimiento } from '../src/validacion.js';

test('las fechas se pueden escribir', () => {
  assert.equal([...'10052012'].reduce((t, n) => conBarras(t + n, t), ''), '10/05/2012');
  assert.equal(conBarras('10', '10/'), '10');
  assert.equal(isoDeTexto('10/05/2012'), '2012-05-10');
  assert.deepEqual(['31/02/2026', '10/05', ''].map(isoDeTexto), ['', '', '']);
  assert.equal(textoDeIso('2012-05-10'), '10/05/2012');
});

test('calendario: semanas de lunes a domingo', () => {
  const semanas = semanasDelMes(2026, 11);
  assert.equal(semanas[0][0].iso, '2026-11-30');
  assert.equal(semanas.at(-1)[6].iso, '2027-01-03');
  assert.ok(semanas.every(s => s.length === 7));
});

test('el calendario deja elegir los mismos dias que acepta el formulario', () => {
  const { min, max } = limitesVencimiento();
  assert.ok(vencimiento(min).ok && vencimiento(max).ok);
  assert.ok(!vencimiento('2020-01-01').ok);
});
