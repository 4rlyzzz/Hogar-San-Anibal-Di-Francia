import { test } from 'node:test';
import assert from 'node:assert/strict';
import { interpretarDictado, interpretarMezclado, sugerirProductosDictados, separarDictado, buscarFecha, corregirNombres, tipoDictado, productoDeNombre, cantidadDeLaIA, desempatarConLocal } from '../src/logica/dictado.js';

const productos = [
  { item: { nombre: 'Arroz', unidad: 'kg' }, categoria: 'Alimentos' },
  { item: { nombre: 'Leche Evaporada Gloria', unidad: 'latas', contenido: 400, medida: 'g' }, categoria: 'Alimentos' },
  { item: { nombre: 'Lentejas', unidad: 'bolsas', contenido: 1, medida: 'kg' }, categoria: 'Alimentos' },
  { item: { nombre: 'Avena', unidad: 'kg' }, categoria: 'Alimentos' },
  { item: { nombre: 'Alcohol', unidad: 'frascos' }, categoria: 'Salud' },
];
const donadores = [{ nombre: 'Parroquia San José' }];

const resumen = texto => interpretarDictado(texto, productos, { donadores, actividades: ['Navidad'] })
  .map(r => [r.producto?.item.nombre ?? null, r.cantidad]);

test('reconoce si es ingreso o salida y lo quita del texto', () => {
  assert.deepEqual(tipoDictado('ingreso de dos kilos de arroz'), { tipo: 'Ingreso', ambos: false, resto: 'dos kilos de arroz' });
  assert.deepEqual(tipoDictado('Salida: tres latas de leche'), { tipo: 'Salida', ambos: false, resto: 'tres latas de leche' });
  // ese "un" no es una cantidad
  assert.deepEqual(tipoDictado('registrar un ingreso de 2 kilos de arroz'), { tipo: 'Ingreso', ambos: false, resto: '2 kilos de arroz' });
  assert.deepEqual(tipoDictado('Salieron 3 latas de leche'), { tipo: 'Salida', ambos: false, resto: '3 latas de leche' });
  assert.equal(tipoDictado('llegó un kilo de arroz').tipo, 'Ingreso');
});

test('sin decirlo no se adivina, y decir los dos se avisa', () => {
  assert.equal(tipoDictado('dos kilos de arroz').tipo, null);
  const dos = tipoDictado('ingreso de arroz y salida de leche');
  assert.equal(dos.tipo, null);
  assert.equal(dos.ambos, true);
});

test('palabras parecidas no cambian el tipo', () => {
  // saco es un envase; sal y salsa son productos
  assert.equal(tipoDictado('un saco de arroz').tipo, null);
  assert.equal(tipoDictado('dos kilos de sal y una salsa').tipo, null);
  assert.equal(tipoDictado('ingreso de un saco de arroz').resto, 'un saco de arroz');
});

test('quitado el tipo, el dictado entiende los productos igual', () => {
  const { resto } = tipoDictado('registrar una salida de dos kilos de arroz y tres latas de leche');
  assert.deepEqual(resumen(resto), [['Arroz', 2], ['Leche Evaporada Gloria', 3]]);
});

test('varios productos con sus cantidades', () => {
  assert.deepEqual(resumen('dos kilos de arroz y tres latas de leche'), [['Arroz', 2], ['Leche Evaporada Gloria', 3]]);
  assert.deepEqual(resumen('10 kilos de arroz, 4 frascos de alcohol'), [['Arroz', 10], ['Alcohol', 4]]);
});

test('sin comas: una cantidad nueva empieza otro producto', () => {
  assert.deepEqual(resumen('5 kilos de arroz 2 frascos de alcohol'), [['Arroz', 5], ['Alcohol', 2]]);
});

test('numeros dichos con palabras y decimales', () => {
  assert.deepEqual(resumen('treinta y dos kilos de arroz'), [['Arroz', 32]]);
  assert.deepEqual(resumen('un kilo y medio de avena'), [['Avena', 1.5]]);
  assert.deepEqual(resumen('2,5 kilos de arroz'), [['Arroz', 2.5]]);
  assert.deepEqual(resumen('una docena de frascos de alcohol'), [['Alcohol', 12]]);
});

test('convierte a la unidad del producto', () => {
  assert.deepEqual(resumen('500 gramos de avena'), [['Avena', 0.5]]);
  // bolsas de 1 kg: 5 kilos son 5 bolsas
  assert.deepEqual(resumen('5 kilos de lentejas'), [['Lentejas', 5]]);
});

test('presentacion que no esta registrada se avisa', () => {
  const [r] = interpretarDictado('3 bolsas de leche de 1 litro', productos);
  assert.ok(r.presentacion, 'deberia avisar que no esta registrada asi');
});

test('donador, actividad y fecha de vencimiento', () => {
  const [r] = interpretarDictado('10 kilos de arroz donado por la parroquia san jose para navidad vence el 15 de octubre de 2030', productos, { donadores, actividades: ['Navidad'] });
  assert.equal(r.producto.item.nombre, 'Arroz');
  assert.equal(r.cantidad, 10);
  assert.equal(r.donador?.nombre, 'Parroquia San José');
  assert.equal(r.actividad, 'Navidad');
  assert.equal(r.vence, '2030-10-15');
});

test('"todo esto lo donó" vale para todos', () => {
  const r = interpretarDictado('2 kilos de arroz, 3 frascos de alcohol, todo esto lo donó la parroquia san josé', productos, { donadores });
  assert.equal(r.length, 2);
  assert.ok(r.every(x => x.donador?.nombre === 'Parroquia San José'));
});

test('producto desconocido se propone como nuevo', () => {
  const [r] = interpretarDictado('4 paquetes de galletas', productos);
  assert.equal(r.producto, null);
  assert.equal(r.cantidad, 4);
  assert.equal(r.nombreDicho, 'galletas');
});

test('separar y fechas', () => {
  assert.deepEqual(separarDictado('arroz, leche y avena'), ['arroz', 'leche', 'avena']);
  const hoy = new Date(2026, 10, 1);
  assert.equal(buscarFecha(['vence', 'en', 'marzo'], hoy).iso, '2027-03-31');
  assert.equal(buscarFecha(['vence', '15', '10', '2027'], hoy).iso, '2027-10-15');
  assert.equal(buscarFecha(['arroz'], hoy), null);
});

test('dictado mixto sin pausas conserva fechas, cantidades y comprador aunque la IA discrepe', () => {
  const catalogo = [
    ...productos,
    { item: { nombre: 'Paracetamol 500 mg', unidad: 'cajas', contenido: 100, medida: 'unidades' }, categoria: 'Salud' },
    { item: { nombre: 'Pollo', unidad: 'kg' }, categoria: 'Alimentos' },
    { item: { nombre: 'Polo Hogar talla M Azul', unidad: 'unidades', tipoMerch: 'promocional' }, categoria: 'Merchandising' },
  ];
  const colegio = { id: '1', nombre: 'Colegio San José' };
  const texto = 'ingreso de seis tarros de leche evaporada gloria de 400 G con fecha de vencimiento del 2 de enero del 2027 ingreso de cinco cajas de Paracetamol de 500 g que vence en el 30 de marzo del 2027 salida de 2 kg de pollo   salida de tres frascos de alcohol  y venta de siete Polo hogar talla M azul compradores por colegio San José con yape';
  const local = interpretarMezclado(texto, catalogo, tipo => ({ tipo, compradores: [colegio], donadores: [colegio] }));
  const ia = [
    { producto: 'Pollo', tipo: 'ingreso', cantidad: 2027 },
    { producto: 'Paracetamol 500 mg', tipo: 'ingreso', cantidad: 5 },
    { producto: 'Polo Hogar talla M Azul', tipo: 'salida', comprador: 'Otra persona', medio_pago: 'efectivo' },
  ];
  for (const filas of [local, sugerirProductosDictados(local, catalogo, ia)]) {
    assert.deepEqual(filas.map(r => [r.tipo, r.producto.item.nombre, r.cantidad, r.vence]), [
      ['Ingreso', 'Leche Evaporada Gloria', 6, '2027-01-02'],
      ['Ingreso', 'Paracetamol 500 mg', 5, '2027-03-30'],
      ['Salida', 'Pollo', 2, null],
      ['Salida', 'Alcohol', 3, null],
      ['Salida', 'Polo Hogar talla M Azul', 7, null],
    ]);
    assert.equal(filas[1].presentacion.texto, 'de 500 g');
    assert.equal(filas[4].comprador, colegio);
    assert.equal(filas[4].donador, null);
    assert.equal(filas[4].medioPago, 'yape-plin');
  }
});

test('un producto repetido conserva el tipo y la cantidad de cada fragmento', () => {
  const texto = 'ingreso de 8 kg de arroz vence el 2 de enero del 2027 salida de 3 kg de arroz';
  const local = interpretarMezclado(texto, productos);
  const ia = [{ producto: 'Arroz', tipo: 'salida', cantidad: 3 }, { producto: 'Arroz', tipo: 'ingreso', cantidad: 8 }];
  assert.deepEqual(sugerirProductosDictados(local, productos, ia).map(r => [r.tipo, r.cantidad, r.vence]), [
    ['Ingreso', 8, '2027-01-02'], ['Salida', 3, null],
  ]);
});

test('protege todas las fechas de un bloque y pide revisar fechas distintas para el mismo producto', () => {
  const filas = interpretarMezclado('ingreso de 2 kilos de arroz vence el 2 de enero del 2027 6 latas de leche vence el 30 de marzo del 2027 4 kilos de avena', productos);
  assert.deepEqual(filas.map(r => [r.cantidad, r.vence]), [[2, '2027-01-02'], [6, '2027-03-30'], [4, null]]);
  const [dudoso] = interpretarMezclado('ingreso de 2 kilos de arroz vence el 2 de enero del 2027 vence el 30 de marzo del 2027', productos);
  assert.equal(dudoso.cantidad, 2);
  assert.equal(dudoso.fechaDudosa, true);
  assert.equal(dudoso.vence, null);
  assert.equal(interpretarMezclado('salida de 2027 kg de arroz', productos)[0].cantidad, 2027);
});

test('una sugerencia de IA ordena las opciones compatibles sin elegir una por el usuario', () => {
  const tazas = ['Taza Navidad', 'Taza Aniversario'].map(nombre => ({ item: { nombre, unidad: 'unidades' }, categoria: 'Merchandising' }));
  const filas = interpretarMezclado('venta de 2 tazas', tazas);
  const [fila] = sugerirProductosDictados(filas, tazas, [{ producto: 'Taza Aniversario', cantidad: 99 }]);
  assert.equal(fila.producto, null);
  assert.deepEqual(fila.dudas.map(p => p.item.nombre), ['Taza Aniversario', 'Taza Navidad']);
  assert.equal(fila.cantidad, 2);
});

test('una dosis no registrada conserva el número dicho y no se sustituye por otra', () => {
  const paracetamol = { item: { nombre: 'Paracetamol 500 mg', unidad: 'cajas' }, categoria: 'Salud' };
  const [distinta] = interpretarMezclado('ingreso de 2 cajas de paracetamol 250 mg', [paracetamol]);
  assert.equal(distinta.producto, null);
  assert.equal(distinta.cantidad, 2);
  assert.match(distinta.dicho, /250 mg/);
  assert.equal(distinta.nombreDicho, 'paracetamol 250 mg');
  const [correcta] = interpretarMezclado('ingreso de 2 cajas de paracetamol quinientos miligramos', [paracetamol]);
  assert.equal(correcta.producto.item.nombre, paracetamol.item.nombre);
  assert.equal(correcta.cantidad, 2);
});

test('corrige nombres mal escuchados', () => {
  assert.equal(corregirNombres('tres latas de leche y borrada de gloria', productos), 'tres latas de Leche Evaporada Gloria');
});

test('el nombre que entendio la IA se busca con su dosis', () => {
  const salud = [
    { item: { id: 1, nombre: 'Paracetamol 100mg', unidad: 'cajas' }, categoria: 'Salud' },
    { item: { id: 2, nombre: 'Paracetamol 50 mg', unidad: 'cajas' }, categoria: 'Salud' },
    { item: { id: 3, nombre: 'Paracetamol Jarabe 120 mg/5 ml', unidad: 'frascos' }, categoria: 'Salud' },
    ...productos,
  ];
  const nombre = dicho => productoDeNombre(dicho, salud).producto?.item.nombre ?? null;
  assert.equal(nombre('Paracetamol 100 mg'), 'Paracetamol 100mg');
  assert.equal(nombre('paracetamol 100 miligramos'), 'Paracetamol 100mg');
  assert.equal(nombre('Paracetamol 50mg'), 'Paracetamol 50 mg');
  assert.equal(nombre('Paracetamol jarabe 120 mg/5 ml'), 'Paracetamol Jarabe 120 mg/5 ml');
  // una dosis que no esta registrada no se cambia por otra
  assert.equal(nombre('Paracetamol 200 mg'), null);
  // sin dosis y con varios: se pregunta cual
  assert.deepEqual(productoDeNombre('Paracetamol', salud).dudas.map(d => d.item.id), [1, 2]);
  // el tamaño registrado aparte del nombre tambien cuenta
  assert.equal(nombre('Leche Gloria 400 g'), 'Leche Evaporada Gloria');
  assert.equal(nombre('Leche Gloria 1 kg'), null);
  assert.equal(nombre('Arroz'), 'Arroz');
  assert.equal(nombre('Fideos'), null);
});

test('el dictado local no repite la medida del nombre', () => {
  const salud = [{ item: { id: 1, nombre: 'Paracetamol 100mg', unidad: 'cajas' }, categoria: 'Salud' }];
  const [r] = interpretarDictado('dos cajas de paracetamol 100 mg', salud);
  assert.equal(r.producto?.item.nombre, 'Paracetamol 100mg');
  assert.equal(r.cantidad, 2);
  assert.equal(r.nombreDicho, 'Paracetamol 100mg');
});

test('la cantidad de la IA no es el tamaño del envase', () => {
  const arroz = { id: 9, nombre: 'Arroz', unidad: 'sacos', contenido: 50, medida: 'kg' };
  // "5 sacos de arroz de 50 kg": la IA devolvio 50 kg, el dictado local entendio 5 sacos
  const cincoSacos = { cantidad: 5, unidadDicha: 'sacos' };
  assert.equal(cantidadDeLaIA(50, 'kg', arroz, cincoSacos), 5);
  assert.equal(cantidadDeLaIA(50, 'sacos', arroz, cincoSacos), 5);
  assert.equal(cantidadDeLaIA(5, 'sacos', arroz, cincoSacos), 5);
  assert.equal(cantidadDeLaIA(5, 'sacos de 50 kg', arroz, null), 5);
  // "50 kilos de arroz" es un saco; "100 kg" son dos
  assert.equal(cantidadDeLaIA(50, 'kilos', arroz, null), 1);
  assert.equal(cantidadDeLaIA(100, 'kg', arroz, null), 2);
  // sin otra pista, 50 sacos son 50 sacos
  assert.equal(cantidadDeLaIA(50, 'sacos', arroz, null), 50);
  assert.equal(cantidadDeLaIA(500, 'gramos', { nombre: 'Avena', unidad: 'kg' }, null), 0.5);
  assert.equal(cantidadDeLaIA('cinco', 'sacos', arroz, cincoSacos), 5);
  assert.deepEqual(interpretarDictado('5 sacos de arroz de 50 kg que vencen el 15 de octubre de 2027', [{ item: arroz, categoria: 'Alimentos' }])
    .map(r => [r.producto?.item.nombre, r.cantidad, r.vence]), [['Arroz', 5, '2027-10-15']]);
});

test('el numero dicho es la cantidad, la presentacion solo describe', () => {
  const para = { id: 1, nombre: 'Paracetamol 100 mg', unidad: 'cajas', contenido: 10, medida: 'unidades' };
  const ari = { id: 2, nombre: 'Arpiprazol 15 mg', unidad: 'blísters', contenido: 10, medida: 'unidades' };
  const salud = [{ item: para, categoria: 'Salud' }, { item: ari, categoria: 'Salud' }];
  const local = texto => interpretarDictado(tipoDictado(texto).resto, salud).map(r => [r.producto?.item.nombre ?? null, r.cantidad]);
  assert.deepEqual(local('Salida de 60 paracetamol, 100 miligramos en cajas de 10 unidades.'), [['Paracetamol 100 mg', 60]]);
  assert.deepEqual(local('Salida de 10 arpiprazol 15 miligramos en blister de 10 unidades.'), [['Arpiprazol 15 mg', 10]]);
  assert.deepEqual(local('salida de 6 cajas de paracetamol 100 mg'), [['Paracetamol 100 mg', 6]]);
  // dicho en unidades se pasa a cajas
  assert.deepEqual(local('salida de 30 unidades de paracetamol 100 mg'), [['Paracetamol 100 mg', 3]]);

  // lo que devuelve la IA: el numero tal cual y la palabra que lo acompaña
  const [r] = interpretarDictado('10 arpiprazol 15 miligramos en blister de 10 unidades', salud);
  assert.equal(cantidadDeLaIA(10, null, ari, r), 10);
  assert.equal(cantidadDeLaIA(10, 'blister', ari, r), 10);
  assert.equal(cantidadDeLaIA(60, null, para, null), 60);
  assert.equal(cantidadDeLaIA(60, 'cajas', para, null), 60);
  assert.equal(cantidadDeLaIA(30, 'unidades', para, null), 3);
});

test('nombres mal escuchados por como suenan', () => {
  const salud = [
    { item: { id: 1, nombre: 'Arpiprazol 15 mg', unidad: 'blísters', contenido: 10, medida: 'unidades' }, categoria: 'Salud' },
    { item: { id: 2, nombre: 'Arpiprazol 50 mg', unidad: 'blísters', contenido: 20, medida: 'unidades' }, categoria: 'Salud' },
    { item: { id: 3, nombre: 'Pollo', unidad: 'kg' }, categoria: 'Alimentos' },
    { item: { id: 4, nombre: 'Bollo', unidad: 'unidades' }, categoria: 'Alimentos' },
  ];
  const nombre = dicho => productoDeNombre(dicho, salud).producto?.item.nombre ?? null;
  // el reconocedor escribio "arbibrasol"
  assert.equal(nombre('Arbibrasol 15 mg'), 'Arpiprazol 15 mg');
  assert.equal(nombre('arbibrasol 50 mg'), 'Arpiprazol 50 mg');
  // la dosis sigue mandando
  assert.equal(nombre('Arbibrasol 30 mg'), null);
  // lo que se escucho igual gana a lo que solo suena parecido
  assert.equal(nombre('pollo'), 'Pollo');
  const [r] = interpretarDictado('15 arbibrasol 15 miligramos en blister de 10 unidades', salud);
  assert.deepEqual([r.producto?.item.nombre, r.cantidad], ['Arpiprazol 15 mg', 15]);
});

test('sin decir cuantos no se inventa la cantidad', () => {
  const salud = [
    { item: { id: 1, nombre: 'Paracetamol 100 mg caja 10 unidades', unidad: 'cajas', contenido: 10, medida: 'unidades' }, categoria: 'Salud' },
    { item: { id: 2, nombre: 'Paracetamol 100 mg caja 20 unidades', unidad: 'cajas', contenido: 20, medida: 'unidades' }, categoria: 'Salud' },
  ];
  const locales = interpretarDictado(tipoDictado('Salida de paracetamol 100 miligramos en cajas de 20 unidades.').resto, salud);
  assert.equal(locales[0].producto?.item.id, 2);
  assert.equal(locales[0].cantidad, null);
  // la IA dijo solo "Paracetamol 100 mg": empatan, y desempata lo que entendio el local
  const ia = productoDeNombre('Paracetamol 100 mg', salud);
  assert.equal(ia.dudas.length, 2);
  const elegido = desempatarConLocal(ia, locales);
  assert.equal(elegido.producto?.item.id, 2);
  // la IA tomo el 20 del tamaño como cantidad: no se usa
  assert.equal(cantidadDeLaIA(20, 'unidades', elegido.producto.item, locales[0]), null);
  assert.equal(cantidadDeLaIA(null, null, elegido.producto.item, locales[0]), null);
  // si se dijo, se respeta
  const [con] = interpretarDictado('salida de 3 paracetamol 100 miligramos en cajas de 20 unidades', salud);
  assert.equal(cantidadDeLaIA(3, 'cajas', con.producto.item, con), 3);
});
