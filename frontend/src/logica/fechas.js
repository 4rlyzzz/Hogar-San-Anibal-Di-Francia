// fechas de los campos y del calendario
const dos = n => String(n).padStart(2, '0');
export const isoDe = d => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
export const nombresMes = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Setiembre', 'Octubre', 'Noviembre', 'Diciembre'];
export const diasSemana = ['LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB', 'DOM'];

// como se escribe una fecha en los campos: '2012-05-10' <-> '10/05/2012'
export const textoDeIso = iso => (iso ? iso.split('-').reverse().join('/') : '');
export function isoDeTexto(texto) {
  const [, dia, mes, anio] = texto.match(/^(\d{2})\/(\d{2})\/(\d{4})$/) ?? [];
  if (!anio) return '';
  const fecha = new Date(Number(anio), Number(mes) - 1, Number(dia));
  const iso = `${anio}-${mes}-${dia}`;
  // 31/02 pasaria a marzo: no es una fecha
  return isoDe(fecha) === iso ? iso : '';
}

// las barras se ponen solas al escribir; antes: lo que habia (para poder borrarlas)
export function conBarras(texto, antes = '') {
  const numeros = texto.replace(/\D/g, '').slice(0, 8);
  let listo = '';
  for (const [i, n] of [...numeros].entries()) listo += n + (i === 1 || i === 3 ? '/' : '');
  return texto.length < antes.length && listo.endsWith('/') ? listo.slice(0, -1) : listo;
}

// semanas del mes (de lunes a domingo) con sus fechas
export function semanasDelMes(anio, mes) {
  const primero = new Date(anio, mes, 1);
  const dia = new Date(anio, mes, 1 - ((primero.getDay() + 6) % 7));
  const semanas = [];
  do {
    semanas.push(Array.from({ length: 7 }, () => {
      const celda = { iso: isoDe(dia), numero: dia.getDate(), delMes: dia.getMonth() === mes };
      dia.setDate(dia.getDate() + 1);
      return celda;
    }));
  } while (dia.getMonth() === mes);
  return semanas;
}
