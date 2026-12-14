"""Los inventarios de la app, en un solo lugar.

En la base se guarda el valor (ej. 'roperia'); en el historial y las alertas va su nombre ('Ropería').
Higiene era parte de Salud ("Salud e higiene"): ahora es un inventario aparte.
"""
import re

from . import merch

# valor que se guarda -> nombre que se muestra
NOMBRES = {
    'alimentos': 'Alimentos',
    'salud': 'Salud',
    'higiene': 'Higiene',
    'limpieza': 'Limpieza',
    'roperia': 'Ropería',
    merch.CATEGORIA: merch.NOMBRE_CATEGORIA,
}

# otras formas en que puede llegar (de la pantalla o de datos viejos)
_SINONIMOS = {'medicinas': 'salud', 'ropería': 'roperia', 'merch': merch.CATEGORIA}

# ropería: que es (la talla va aparte). 'otro' es libre: toallas, frazadas, medias... lo que escriba el hogar
PRENDAS = {'polo': 'Polo', 'pantalon': 'Pantalón', 'calzado': 'Calzado', 'otro': 'Otro'}
# las que se cuentan por niño: cuantas tiene y cuantas debe tener como minimo
PRENDAS_POR_NINO = ('polo', 'pantalon', 'calzado')
# mientras el hogar no los cambie desde la app
MINIMOS_INICIALES = {'polo': 1, 'pantalon': 1, 'calzado': 1}
LARGO_TALLA = 12
# en 'otro' tambien puede ser un tamaño: "1 plaza y media"
LARGO_TAMANO = 20
LARGO_DETALLE = 40

SUBCATEGORIAS = {
    'alimentos': {
        'secos': 'Secos', 'desayunos': 'Desayunos y cereales', 'lacteos': 'Lácteos y huevos',
        'conservas': 'Conservas', 'condimentos': 'Condimentos',
        'frescos': 'Frescos',
    },
    'higiene': {'frecuente': 'Mayor frecuencia', 'corporal': 'Higiene corporal', 'piel': 'Cuidado de la piel'},
    'salud': {'medicamentos': 'Medicamentos', 'farmacia': 'Farmacia'},
}


def grupo(categoria):
    """'Ropería', 'roperia', 'ROPERIA' -> 'roperia'. Lo desconocido va a Alimentos (como antes)."""
    c = str(categoria or '').strip().lower()
    c = _SINONIMOS.get(c, c)
    return c if c in NOMBRES else 'alimentos'


def nombre(producto):
    """El nombre del inventario de un producto: 'Ropería'."""
    return NOMBRES[grupo(producto.get('categoria'))]


def subcategoria(categoria, valor):
    if valor in (None, ''):
        return None
    opciones = SUBCATEGORIAS.get(categoria, {})
    if valor not in opciones:
        raise ValueError('Elige la subcategoría de la lista')
    return valor


def texto(valor, maximo):
    return ' '.join(str(valor or '').split())[:maximo]


def prenda_desde(datos):
    """Campos propios de una prenda de ropería: {'prenda', 'talla', 'detalle'}.
    Lanza ValueError con el mensaje para la pantalla si falta algo."""
    prenda = str(datos.get('prenda') or '').strip().lower()
    if prenda not in PRENDAS:
        raise ValueError('Elige qué es de la lista')
    otro = prenda == 'otro'
    talla = texto(datos.get('talla'), LARGO_TAMANO if otro else LARGO_TALLA)
    if not talla and not otro:
        raise ValueError('Falta la talla')
    detalle = texto(datos.get('detalle'), LARGO_DETALLE)
    if otro and not detalle:
        raise ValueError('Escribe qué es (ej. Frazada)')
    # S, M, L en mayuscula; numeros (30, 40) tal cual; un tamaño ("2 plazas") como se escribio
    return {'prenda': prenda, 'talla': talla.upper() if not otro or es_talla(talla) else talla, 'detalle': detalle}


def es_talla(talla):
    """'M', '38' o '38-40' son tallas; 'grande' o '2 plazas' no."""
    return bool(re.fullmatch(r'(X{0,3}S|M|X{0,3}L|\d{1,3}(-\d{1,3})?)', talla.upper()))


# ---------- los niños (casa_residentes): nombre completo guardado, nombre corto en la pantalla ----------
# "de la Cruz", "del Carpio", "San Martín": el primer apellido lleva sus particulas
PARTICULAS_APELLIDO = ('de', 'del', 'la', 'las', 'los', 'san', 'santa')


def apellidos_propios(texto):
    """'QUISPE de la cruz' -> 'Quispe de la Cruz' (las particulas en minuscula)."""
    return ' '.join(p.lower() if p.lower() in PARTICULAS_APELLIDO else p[:1].upper() + p[1:].lower()
                    for p in str(texto or '').split())


def nombre_corto(nombre, apellidos=''):
    """Primer nombre y primer apellido: ('Mateo Alejandro', 'Quispe Mamani') -> 'Mateo Quispe',
    ('Ana', 'de la Cruz Rojas') -> 'Ana de la Cruz'. Sin apellidos (datos de antes): el nombre como esta.
    Igual que nombreCorto en frontend/src/logica/roperia.js."""
    nombres = str(nombre or '').split()
    if not nombres or not str(apellidos or '').strip():
        return ' '.join(nombres)
    primero = []
    for p in str(apellidos).split():
        primero.append(p)
        if p.lower() not in PARTICULAS_APELLIDO:
            break
    return f"{nombres[0]} {' '.join(primero)}"


def etiquetas_ninos(residentes):
    """{_id: 'Mateo Quispe'}: como se eligen en la app y quedan en las salidas ("para").
    Si dos tienen el mismo nombre corto, con su grupo: 'Mateo Quispe (Angelitos)'."""
    cortos = {r['_id']: nombre_corto(r.get('nombre'), r.get('apellidos')) for r in residentes}
    repetidos = [c.lower() for c in cortos.values()]
    return {
        r['_id']: f"{cortos[r['_id']]} ({r['casa']})" if repetidos.count(cortos[r['_id']].lower()) > 1 and r.get('casa') else cortos[r['_id']]
        for r in residentes
    }


def unidad_prenda(prenda, elegida=None):
    """El calzado va en pares; 'otro' como lo elija quien lo crea (medias: pares, frazadas: unidades)."""
    if prenda == 'otro' and elegida in ('unidades', 'pares'):
        return elegida
    return 'pares' if prenda == 'calzado' else 'unidades'


def nombre_prenda(prenda):
    """'Polo talla M', 'Pantalón talla 28 buzo', 'Frazada 2 plazas', 'Mochila' (la pantalla lo arma igual)."""
    talla, detalle = prenda['talla'], prenda['detalle']
    if prenda['prenda'] == 'otro':
        partes = [detalle[:1].upper() + detalle[1:], f'talla {talla}' if es_talla(talla) else talla]
    else:
        partes = [PRENDAS[prenda['prenda']], f'talla {talla}', detalle]
    return ' '.join(p for p in partes if p)[:60]
