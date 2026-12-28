"""Un solo formato para lo que se escribe: solo mayusculas, espacios y medidas, nunca los numeros.

Las mismas reglas estan en frontend/src/logica/formato.js, y las dos se prueban con frontend/pruebas/formatos.json.
"""
import re

CONECTORES = {'de', 'del', 'la', 'las', 'el', 'los', 'y', 'e', 'o', 'u', 'en', 'con', 'sin', 'para', 'por', 'a', 'al', 'x'}
PARTICULAS = {'de', 'del', 'la', 'las', 'los', 'y'}
MEDIDAS = {
    'mg': 'mg', 'mcg': 'mcg', 'g': 'g', 'gr': 'g', 'grs': 'g', 'kg': 'kg', 'kgs': 'kg', 'ml': 'ml', 'l': 'L', 'lt': 'L', 'lts': 'L',
    'cc': 'cc', 'oz': 'oz', 'lb': 'lb', 'cm': 'cm', 'mm': 'mm', 'ui': 'UI',
}
SIGLAS = {'UHT', 'SIS', 'DNI', 'TAC', 'TEC', 'EEG', 'ECG', 'VIH', 'UCI', 'HTA', 'TDAH', 'ITU', 'COVID', 'ONG', 'RUC', 'UCSP'}
PROPIOS = {
    'goyoneche': 'Goyoneche', 'honorio': 'Honorio', 'delgado': 'Delgado', 'pierinella': 'Pierinella', 'arequipa': 'Arequipa',
    'essalud': 'EsSalud',
}

LETRA = r'[^\W\d_]'
_NUMERO_CON_MEDIDA = re.compile(rf'(?<![^\W_.,])(?<![.,])([0-9]+(?:[.,][0-9]+)?) *({"|".join(MEDIDAS)})(?![^\W_])', re.I)
_PALABRA = re.compile(rf'{LETRA}+')


def _capital(p):
    return p[:1].upper() + p[1:]


def _espacios(t):
    return re.sub(r'[^\S\n]+', ' ', str(t or '')).strip()


def medidas(texto):
    """'2MG' -> '2 mg', '9 %' -> '9%'"""
    t = _NUMERO_CON_MEDIDA.sub(lambda m: f'{m[1]} {MEDIDAS[m[2].lower()]}', _espacios(texto))
    return re.sub(r'([0-9]) +%', r'\1%', t)


def _todo_mayuscula(texto):
    palabras = [p for p in _PALABRA.findall(_NUMERO_CON_MEDIDA.sub(' ', texto)) if p not in SIGLAS]
    return any(len(p) >= 3 for p in palabras) and all(p == p.upper() for p in palabras)


def nombre(texto):
    """Productos: 'GASAS 10X10 Cm' -> 'Gasas 10 x 10 cm'"""
    grita = _todo_mayuscula(_espacios(texto))
    t = medidas(texto)
    t = re.sub(r'([0-9]) *x *(?=[0-9])', r'\1 x ', t, flags=re.I)
    t = re.sub(r'(\S) *\+ *(?=[^\W_]|\()', r'\1 + ', t)
    t = re.sub(r' +\)', ')', re.sub(r'\( +', '(', t))
    t = re.sub(r'([0-9] (?:mg|mcg|g|kg|ml|L|cc|oz|lb|cm|mm|UI))\.(?= |$)', r'\1', t)
    t = medidas(re.sub(r'\.$', '', t))
    primera = True

    def palabra(m):
        nonlocal primera
        inicio, primera = primera, False
        p, i = m[0], m.start()
        antes = t[i - 1] if i else ' '
        despues = t[m.end()] if m.end() < len(t) else ' '
        baja = p.lower()
        if antes.isdigit() or despues.isdigit() or (re.search(r'[0-9] $', t[:i]) and MEDIDAS.get(baja) == p):
            return p
        # "Talla G" es una talla, no gramos
        if re.search(r'talla $', t[:i], re.I) and re.fullmatch(r'x*[sl]|m|g', baja):
            return p.upper()
        if baja in MEDIDAS and antes == '/':
            return MEDIDAS[baja]
        # sin numero, una letra sola puede ser otra cosa
        if baja in MEDIDAS and antes == ' ' and not inicio:
            return MEDIDAS[baja] if len(p) > 1 else p
        if p in SIGLAS:
            return p
        if antes in "'’" and len(p) > 1:
            return _capital(baja) if grita or p == baja else p
        if despues in "'’" and len(p) == 1:
            return p.upper()
        if not grita and (antes in '/.' or despues == '/'):
            return p
        if antes in "'’":
            return baja
        if not inicio and baja in CONECTORES and (len(p) > 1 or p == baja):
            return baja
        if p == baja:
            return _capital(p)
        if p != p.upper():
            return p
        return _capital(baja) if len(p) > 1 and (len(p) >= 5 or (grita and re.search('[aeiouáéíóú]', baja))) else p

    return _PALABRA.sub(palabra, t)


def sin_gritar(texto):
    limpio = _espacios(texto)
    if not _todo_mayuscula(limpio):
        return medidas(limpio)
    t = medidas(_PALABRA.sub(lambda m: m[0] if m[0] in SIGLAS else PROPIOS.get(m[0].lower(), m[0].lower()), limpio))
    t = re.sub(rf'(?<!{LETRA})(dra?)(\.? )({LETRA})', lambda m: _capital(m[1]) + m[2] + m[3].upper(), t)
    return re.sub(rf'({LETRA}{{5}}[.!?] +)({LETRA})', lambda m: m[1] + m[2].upper(), t)


def texto(valor):
    """Notas y detalles: 'RECOJO DE MEDICAMENTOS' -> 'Recojo de medicamentos'"""
    t = re.sub(rf' +([.,;:])(?={LETRA})', r'\1 ', _espacios(valor))
    return _capital(sin_gritar(re.sub(r' +([.,;:])(?= |$)', r'\1', t, flags=re.M)))


def persona(valor):
    """'MANUEL DE LA CRUZ' -> 'Manuel de la Cruz'"""
    limpio = ' '.join(str(valor or '').split())
    if _todo_mayuscula(limpio):
        limpio = limpio.lower()
    return ' '.join(p.lower() if i and p.lower() in PARTICULAS else _capital(p) for i, p in enumerate(limpio.split(' ')))
