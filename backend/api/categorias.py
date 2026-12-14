"""Los inventarios de la app, en un solo lugar.

En la base se guarda el valor (ej. 'roperia'); en el historial y las alertas va su nombre ('Ropería').
Higiene era parte de Salud ("Salud e higiene"): ahora es un inventario aparte.
"""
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

# ropería: que prenda es (la talla va aparte)
PRENDAS = {'polo': 'Polo', 'pantalon': 'Pantalón', 'calzado': 'Calzado', 'otro': 'Otra prenda'}
LARGO_TALLA = 12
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
        raise ValueError('Elige qué prenda es: polo, pantalón, calzado u otra')
    talla = texto(datos.get('talla'), LARGO_TALLA)
    if not talla:
        raise ValueError('Falta la talla')
    # S, M, L en mayuscula; numeros (30, 40) tal cual
    return {'prenda': prenda, 'talla': talla.upper(), 'detalle': texto(datos.get('detalle'), LARGO_DETALLE)}
