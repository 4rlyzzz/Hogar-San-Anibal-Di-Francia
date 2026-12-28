import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { formatoNombre, formatoTexto, nombrePersona, sinGritar } from '../src/logica/formato.js';
import { reglas } from '../src/validacion.js';

// los mismos casos los revisa el backend (tests/test_formato.py)
const casos = JSON.parse(readFileSync(new URL('./formatos.json', import.meta.url), 'utf8'));

for (const [que, formato] of [['nombre', formatoNombre], ['texto', formatoTexto], ['persona', nombrePersona]]) {
  test(`un solo formato: ${que}`, () => {
    for (const [escrito, queda] of casos[que]) {
      assert.equal(formato(escrito), queda);
      // guardarlo otra vez no lo cambia
      assert.equal(formato(queda), queda);
    }
  });
}

test('cada campo se guarda con su formato', () => {
  assert.equal(reglas.nombreProducto('GASAS 10X10 Cm').valor, 'Gasas 10 x 10 cm');
  assert.equal(reglas.actividadOtra('RECOJO DE MEDICAMENTOS').valor, 'Recojo de medicamentos');
  assert.equal(reglas.observaciones('').valor, '');
  assert.equal(reglas.nino('MANUEL QUISPE').valor, 'Manuel Quispe');
  assert.equal(reglas.presentacionMerch('CAJA 900G').valor, 'caja 900 g');
  assert.equal(sinGritar('BUZO'), 'buzo');
});
