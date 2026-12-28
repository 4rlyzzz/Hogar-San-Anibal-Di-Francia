// ---------- un solo formato para todo lo que se escribe ----------
// solo cambia mayusculas, espacios y medidas: nunca los numeros ni las letras de una palabra
// las mismas reglas estan en backend/api/formato.py, y las dos se prueban con pruebas/formatos.json

const conectores = new Set(['de', 'del', 'la', 'las', 'el', 'los', 'y', 'e', 'o', 'u', 'en', 'con', 'sin', 'para', 'por', 'a', 'al', 'x']);
const particulas = new Set(['de', 'del', 'la', 'las', 'los', 'y']);
const medidas = {
  mg: 'mg', mcg: 'mcg', g: 'g', gr: 'g', grs: 'g', kg: 'kg', kgs: 'kg', ml: 'ml', l: 'L', lt: 'L', lts: 'L',
  cc: 'cc', oz: 'oz', lb: 'lb', cm: 'cm', mm: 'mm', ui: 'UI',
};
const siglas = new Set(['UHT', 'SIS', 'DNI', 'TAC', 'TEC', 'EEG', 'ECG', 'VIH', 'UCI', 'HTA', 'TDAH', 'ITU', 'COVID', 'ONG', 'RUC', 'UCSP']);
// en un texto que venia todo en mayusculas, estos nombres la conservan
const propios = {
  goyoneche: 'Goyoneche', honorio: 'Honorio', delgado: 'Delgado', pierinella: 'Pierinella', arequipa: 'Arequipa', essalud: 'EsSalud',
};

const numeroConMedida = new RegExp(`(?<![\\p{L}\\d.,])(\\d+(?:[.,]\\d+)?) *(${Object.keys(medidas).join('|')})(?![\\p{L}\\d])`, 'giu');
const letras = /\p{L}+/gu;
const capital = p => p.charAt(0).toUpperCase() + p.slice(1);
const espacios = t => String(t ?? '').replace(/[^\S\n]+/g, ' ').trim();

// "2MG" -> "2 mg", "400mg/5ML" -> "400 mg/5 ml", "9 %" -> "9%"
export function formatoMedidas(texto) {
  return espacios(texto)
    .replace(numeroConMedida, (_, n, m) => `${n} ${medidas[m.toLowerCase()]}`)
    .replace(/(\d) +%/g, '$1%');
}

// todo en mayusculas, sin contar las medidas ni las siglas
function todoMayuscula(texto) {
  const palabras = (texto.replace(numeroConMedida, ' ').match(letras) ?? []).filter(p => !siglas.has(p));
  return palabras.some(p => p.length >= 3) && palabras.every(p => p === p.toUpperCase());
}

// productos: "GASAS 10X10 Cm" -> "Gasas 10 x 10 cm", "betametasona+clotrimazol" -> "Betametasona + Clotrimazol"
export function formatoNombre(texto) {
  const grita = todoMayuscula(espacios(texto));
  const t = formatoMedidas(formatoMedidas(texto)
    .replace(/(\d) *x *(?=\d)/gi, '$1 x ')
    .replace(/(\S) *\+ *(?=[\p{L}\d(])/gu, '$1 + ')
    .replace(/\( +/g, '(').replace(/ +\)/g, ')')
    .replace(/(\d (?:mg|mcg|g|kg|ml|L|cc|oz|lb|cm|mm|UI))\.(?= |$)/g, '$1')
    .replace(/\.$/, ''));
  let primera = true;
  return t.replace(letras, (p, i) => {
    const inicio = primera;
    primera = false;
    const antes = t[i - 1] ?? ' ';
    const despues = t[i + p.length] ?? ' ';
    const minuscula = p.toLowerCase();
    // la medida ya quedo bien ("5 mg/ml"); B12, m/ml y par/fen no se tocan
    if (/\d/.test(antes) || /\d/.test(despues) || (/\d $/.test(t.slice(0, i)) && medidas[minuscula] === p)) return p;
    // "Talla G" es una talla, no gramos
    if (/talla $/i.test(t.slice(0, i)) && /^(x*[sl]|m|g)$/.test(minuscula)) return p.toUpperCase();
    if (antes === '/' && minuscula in medidas) return medidas[minuscula];
    // sin numero, una letra sola puede ser otra cosa
    if (antes === ' ' && !inicio && minuscula in medidas) return p.length > 1 ? medidas[minuscula] : p;
    if (siglas.has(p)) return p;
    // D'Onofrio
    if (/['’]/.test(antes) && p.length > 1) return grita || p === minuscula ? capital(minuscula) : p;
    if (/['’]/.test(despues) && p.length === 1) return p.toUpperCase();
    if (!grita && (/[/.]/.test(antes) || despues === '/')) return p;
    if (/['’]/.test(antes)) return minuscula;
    // "Vitamina E": una letra sola en mayuscula se queda
    if (!inicio && conectores.has(minuscula) && (p.length > 1 || p === minuscula)) return minuscula;
    if (p === minuscula) return capital(p);
    if (p !== p.toUpperCase()) return p;
    // en mayusculas: se baja si todo venia asi o si es larga; las siglas sin vocales (XL) quedan
    return p.length > 1 && (p.length >= 5 || (grita && /[aeiouáéíóú]/i.test(p))) ? capital(minuscula) : p;
  });
}

// si todo venia en mayusculas, a minusculas (menos siglas y nombres conocidos)
export function sinGritar(texto) {
  const limpio = espacios(texto);
  if (!todoMayuscula(limpio)) return formatoMedidas(limpio);
  const bajo = limpio.replace(letras, p => (siglas.has(p) ? p : propios[p.toLowerCase()] ?? p.toLowerCase()));
  return formatoMedidas(bajo)
    .replace(/(?<!\p{L})(dra?)(\.? )(\p{L})/gu, (_, d, s, l) => capital(d) + s + l.toUpperCase())
    .replace(/(\p{L}{5}[.!?] +)(\p{L})/gu, (_, a, l) => a + l.toUpperCase());
}

// notas y detalles: "RECOJO DE MEDICAMENTOS" -> "Recojo de medicamentos"
export function formatoTexto(texto) {
  return capital(sinGritar(espacios(texto)
    .replace(/ +([.,;:])(?=\p{L})/gu, '$1 ').replace(/ +([.,;:])(?= |$)/gm, '$1')));
}

// personas: "MANUEL DE LA CRUZ" -> "Manuel de la Cruz"; "Ana McDonald" se queda
export function nombrePersona(nombre) {
  const limpio = String(nombre ?? '').trim().replace(/\s+/g, ' ');
  return (todoMayuscula(limpio) ? limpio.toLowerCase() : limpio).split(' ')
    .map((p, i) => (i > 0 && particulas.has(p.toLowerCase()) ? p.toLowerCase() : capital(p)))
    .join(' ');
}
