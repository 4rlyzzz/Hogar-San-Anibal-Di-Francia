from django.core.management.base import CommandError

from api import categorias
from api.couchdb_service import get_documents_by_type, slug


def buscar_producto(nombre, origen=None):
    productos, status = get_documents_by_type('producto')
    if status != 200:
        raise CommandError(f'No se pudo leer la base ({status})')
    encontrados = [p for p in productos if slug(p.get('nombre')) == slug(nombre)
                   and (not origen or categorias.grupo(p.get('categoria')) == categorias.grupo(origen))]
    if not encontrados:
        parecidos = [p['nombre'] for p in productos if slug(nombre) in slug(p.get('nombre'))][:5]
        raise CommandError(f'No hay un producto "{nombre}"' + (f'. Parecidos: {", ".join(parecidos)}' if parecidos else ''))
    if len(encontrados) > 1:
        raise CommandError(f'Hay {len(encontrados)} productos "{nombre}" ('
                           + ', '.join(categorias.nombre(p) for p in encontrados) + '): di cual con --de')
    return encontrados[0], productos


def movimientos_de(producto, productos, todos=None):
    if todos is None:
        todos, status = get_documents_by_type('movimiento')
        if status != 200:
            raise CommandError(f'No se pudieron leer los movimientos ({status})')
    existentes = {p['_id'] for p in productos}
    nombres = {producto.get('nombre'), *(producto.get('unidos') or [])}
    nombre_categoria = categorias.nombre(producto)
    return [m for m in todos if m.get('producto_id') == producto['_id'] or (
        m.get('producto_id') not in existentes and m.get('categoria') == nombre_categoria and m.get('insumo') in nombres)]
