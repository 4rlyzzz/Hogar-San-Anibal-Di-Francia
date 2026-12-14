import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  nombrePrenda, unidadPrenda, ordenTallas, necesidades, textoPedido, residenteDesdeDoc, nombreCorto, etiquetasNinos, textoQuienes, nombreFila,
  notaFalta, pedidoPorPrenda, resumenPedido, faltanPorResidente, opcionesPorCasa, textoMinimos, textoAlcanza, tallaLibre, vieneEnPares, ninosDelGrupo, reparto, otrasPrendas, pedidoRoperia,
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
  // no tienen, aunque haya guardado para darles
  assert.deepEqual([...faltanPorResidente([pantalones, calzado]).keys()], ['a', 'b', 'c']);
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

test('se muestra el primer nombre y el primer apellido', () => {
  assert.equal(nombreCorto('Mateo Alejandro', 'Quispe Mamani'), 'Mateo Quispe');
  assert.equal(nombreCorto('Ana', 'de la Cruz Rojas'), 'Ana de la Cruz');
  assert.equal(nombreCorto('Luis', 'San Martín Paredes'), 'Luis San Martín');
  // los de antes, sin apellidos
  assert.equal(nombreCorto('Juan Pablo', ''), 'Juan Pablo');
});

test('en "para quién" va el grupo solo si hay dos con el mismo nombre corto', () => {
  const residentes = [
    { _id: 'a', nombre: 'Gabriel', apellidos: 'Quispe Rojas', casa: 'Angelitos' },
    { _id: 'b', nombre: 'Gabriel José', apellidos: 'Quispe Díaz', casa: 'Franciscos' },
    { _id: 'c', nombre: 'Lucas', apellidos: 'Flores', casa: 'Angelitos' },
  ].map(residenteDesdeDoc);
  assert.deepEqual([...etiquetasNinos(residentes).values()], ['Gabriel Quispe (Angelitos)', 'Gabriel Quispe (Franciscos)', 'Lucas Flores']);
});

test('lista de niños agrupada por casa', () => {
  const nombres = ['Mateo (Angelitos)', 'Bruno (Franciscos)', 'Andrés (Franciscos)', 'Pepe', 'Luis (Nazarenos)', 'Diego (Angelitos)'];
  assert.deepEqual(opcionesPorCasa(nombres), [
    [null, 'Angelitos'], ['Diego (Angelitos)', 'Diego'], ['Mateo (Angelitos)', 'Mateo'],
    [null, 'Franciscos'], ['Andrés (Franciscos)', 'Andrés'], ['Bruno (Franciscos)', 'Bruno'],
    [null, 'Nazarenos'], ['Luis (Nazarenos)', 'Luis'],
    [null, 'Otros'], ['Pepe', 'Pepe'],
  ]);
});

test('lista de niños por casa con los de Tallas: se ve su nombre corto', () => {
  const residentes = [
    { _id: 'm', nombre: 'Mateo Alejandro', apellidos: 'Quispe Mamani', casa: 'Franciscos' },
    { _id: 'd', nombre: 'Diego', apellidos: 'Huamán', casa: 'Angelitos' },
  ].map(residenteDesdeDoc);
  assert.deepEqual(opcionesPorCasa(['Mateo Quispe', 'Diego Huamán', 'Rosa (de fuera)', 'Pepe'], residentes), [
    [null, 'Angelitos'], ['Diego Huamán', 'Diego Huamán'],
    [null, 'Franciscos'], ['Mateo Quispe', 'Mateo Quispe'],
    [null, 'de fuera'], ['Rosa (de fuera)', 'Rosa'],
    [null, 'Otros'], ['Pepe', 'Pepe'],
  ]);
});

test('mínimo por niño: falta la diferencia con lo que ya tiene', () => {
  const minimos = { polo: 3, pantalon: 2, calzado: 1 };
  const residentes = [
    { _id: 'm', nombre: 'Mateo', polo: 'S', tiene: { polo: 1 } },
    { _id: 'b', nombre: 'Bruno', polo: 'S', tiene: { polo: 3 } },
    { _id: 'l', nombre: 'Luis', polo: 'S' },
  ].map(residenteDesdeDoc);
  const fila = hay => necesidades(residentes, hay ? [{ prenda: 'polo', talla: 'S', cantidad: hay }] : [], minimos)[0].filas[0];
  // Mateo 2, Bruno ninguna, Luis 3
  const sin = fila(0);
  assert.deepEqual([sin.necesitan, sin.hay, sin.faltan], [5, 0, 5]);
  assert.deepEqual(sin.quienes.map(q => [q.nombre, q.necesita, q.faltan, q.cubierto]), [['Mateo', 2, 2, false], ['Bruno', 0, 0, true], ['Luis', 3, 3, false]]);
  // la primera es para quien no tiene ninguna
  assert.deepEqual(fila(1).quienes.map(q => q.faltan), [2, 0, 2]);
  assert.deepEqual(fila(3).quienes.map(q => q.faltan), [1, 0, 1]);
  assert.deepEqual([fila(5).estado, fila(6).estado, fila(6).sobran], ['justo', 'sobra', 1]);
  assert.deepEqual([...faltanPorResidente(necesidades(residentes, [], minimos)).keys()], ['m', 'l']);
  assert.deepEqual(textoPedido(necesidades(residentes, [], minimos)), ['5 polos talla S']);
});

test('con el mínimo en 0 no se pide, y quien ya tiene de más no resta a los otros', () => {
  const residentes = [{ _id: 'm', nombre: 'Mateo', polo: 'S', tiene: { polo: 9 } }, { _id: 'l', nombre: 'Luis', polo: 'S' }].map(residenteDesdeDoc);
  assert.equal(necesidades(residentes, [], { polo: 0, pantalon: 0, calzado: 0 })[0].filas[0].estado, 'justo');
  assert.equal(necesidades(residentes, [], { polo: 3, pantalon: 2, calzado: 1 })[0].filas[0].faltan, 3);
  assert.equal(textoMinimos({ polo: 3, pantalon: 2, calzado: 1 }), '3 polos · 2 pantalones · 1 par de calzado');
});

test('la nota cuenta niños, no prendas', () => {
  const residentes = [{ _id: 'c', nombre: 'Caro', pantalon: '28', pantalonTipo: 'overol' }, { _id: 'e', nombre: 'Eva', pantalon: '28' }].map(residenteDesdeDoc);
  const f = necesidades(residentes, [], { polo: 3, pantalon: 2, calzado: 1 })[1].filas[0];
  assert.equal(f.faltan, 4);
  assert.equal(notaFalta(f), '1 prefiere overol');
});

test('polo: quien prefiere manga larga la recibe primero', () => {
  const residentes = [{ _id: 'a', nombre: 'Ana', polo: 'S' }, { _id: 'b', nombre: 'Beto', polo: 'S', poloTipo: 'Manga larga' }].map(residenteDesdeDoc);
  const [polos] = necesidades(residentes, [{ prenda: 'polo', talla: 'S', detalle: 'manga larga', cantidad: 1 }]);
  assert.deepEqual(polos.filas[0].quienes.map(q => [q.nombre, q.cubierto]), [['Ana', false], ['Beto', true]]);
  assert.deepEqual(textoPedido(necesidades(residentes, [])), ['2 polos talla S (1 manga larga)']);
});

test('en "Otro" se escribe libre: frazadas, toallas, medias...', () => {
  const nombre = (detalle, talla) => nombrePrenda({ prenda: 'otro', detalle, talla });
  assert.equal(nombre('toalla', 'grande'), 'Toalla grande');
  assert.equal(nombre('Frazada', ' 2  plazas '), 'Frazada 2 plazas');
  assert.equal(nombre('Medias', '38-40'), 'Medias talla 38-40');
  assert.equal(nombre('Ropa interior', 'xl'), 'Ropa interior talla XL');
  assert.equal(nombre('Mochila', ''), 'Mochila');
  assert.deepEqual([unidadPrenda('otro', 'pares'), unidadPrenda('otro', ''), unidadPrenda('polo', 'pares')], ['pares', 'unidades', 'unidades']);
  assert.deepEqual(['medias', 'Guantes de lana', 'Frazada', 'Mediana'].map(vieneEnPares), [true, true, false, false]);
  assert.deepEqual(['s', 'Grande', '28'].map(tallaLibre), ['S', 'Grande', '28']);
  const texto = talla => textoPresentacion({ prenda: 'otro', talla, detalle: 'Frazada' });
  assert.deepEqual([texto('2 plazas'), texto('M'), texto('')], ['2 plazas', 'Talla M', 'Sin talla']);
});

test('para cuántos alcanza, sin decir a quién', () => {
  const residentes = ['Ana', 'Beto', 'Caro', 'Dani', 'Eva'].map(nombre => residenteDesdeDoc({ _id: nombre, nombre, polo: 'M' }));
  const texto = (hay, lista = residentes) => textoAlcanza(necesidades(lista, [{ prenda: 'polo', talla: 'M', cantidad: hay }])[0].filas[0]);
  assert.equal(texto(3), 'Hay 3: alcanza para 3 niños y falta para 2');
  assert.equal(texto(0), 'No hay: falta para 5 niños');
  assert.equal(texto(7), 'Hay 7: alcanza para los 5 niños que necesitan');
  assert.equal(texto(2, residentes.slice(0, 1)), 'Hay 2: alcanza para el niño que necesita');
  assert.equal(texto(2, [residenteDesdeDoc({ _id: 'a', nombre: 'Ana', polo: 'M', tiene: { polo: 1 } })]), 'Todos ya tienen. Hay 2 de reserva');
  assert.equal(texto(2, []), 'Hay 2 y nadie usa esta talla');
});

test('salida para un grupo: cuántos niños son y cuánto le toca a cada uno', () => {
  const residentes = [['Ana', 'Angelitos', 'M'], ['Beto', 'Angelitos', 'S'], ['Caro', 'Angelitos', 'M'], ['Dani', 'Josefinos', 'M']].map(([nombre, casa, polo]) => residenteDesdeDoc({ nombre, casa, polo }));
  // las medias son para todos; el polo M, para los que usan M
  assert.deepEqual(ninosDelGrupo(residentes, 'Angelitos', { prenda: 'otro', talla: '' }), { porTalla: false, cuantos: 3 });
  assert.deepEqual(ninosDelGrupo(residentes, 'Angelitos', { prenda: 'polo', talla: 'M' }), { porTalla: true, cuantos: 2 });
  assert.equal(ninosDelGrupo(residentes, 'Josefinos', { prenda: 'polo', talla: 'S' }).cuantos, 0);
  assert.deepEqual(reparto(1, 5), { alcanza: false, texto: 'Con 1 no alcanza para todos' });
  assert.equal(reparto(5, 5).texto, '1 para cada uno');
  assert.equal(reparto(12, 5).texto, '2 para cada uno y sobran 2');
  assert.equal(reparto(0, 5).texto, '');
  // mas de lo que hay: no se reparte (se avisa en la cantidad)
  assert.equal(reparto(20, 5, 8).texto, '');
  assert.equal(reparto(5, 5, 8).texto, '1 para cada uno');
});

test('lo demás (frazadas, medias) se pide por su stock mínimo', () => {
  const roperia = [
    { id: 1, prenda: 'polo', talla: 'M', nombre: 'Polo talla M', cantidad: 0, minimo: 5, unidad: 'unidades' },
    { id: 2, prenda: 'otro', detalle: 'Frazada', talla: '2 plazas', nombre: 'Frazada 2 plazas', cantidad: 2, minimo: 5, unidad: 'unidades' },
    { id: 3, prenda: 'otro', detalle: 'Medias', talla: '', nombre: 'Medias', cantidad: 8, minimo: 9, unidad: 'pares' },
    { id: 4, prenda: 'otro', detalle: 'Toalla', talla: '', nombre: 'Toalla', cantidad: 8, minimo: 2, unidad: 'unidades' },
  ];
  assert.deepEqual(otrasPrendas(roperia).map(o => [o.nombre, o.faltan]), [['Frazada 2 plazas', 3], ['Medias', 1], ['Toalla', 0]]);
  const r = pedidoRoperia({ residentes: [residenteDesdeDoc({ _id: 'a', nombre: 'Ana', polo: 'M' })], roperia, minimosRoperia: { polo: 1, pantalon: 1, calzado: 1 } });
  assert.equal(r.total, 5);
  assert.deepEqual(r.lineas, ['1 polo talla M', 'Frazada 2 plazas: 3', 'Medias: 1 par']);
  assert.equal(resumenPedido(r.pedido), '1 polo · 4 de otros');
});
