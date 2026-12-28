from django.core.management.base import BaseCommand, CommandError

from api import categorias
from api.couchdb_service import (
    SinCambios,
    actualizar_con_reintento,
    get_documents_by_type,
    slug,
    update_document,
)
from api.management.buscar import movimientos_de


class Command(BaseCommand):
    help = ('Pone una subcategoria a los productos de un inventario que no tienen ninguna, y a sus movimientos. '
            'Ej: python manage.py poner_subcategoria salud medicamentos --excepto "Ravel" '
            '(sin --si solo muestra lo que cambiaria)')

    def add_arguments(self, parser):
        parser.add_argument('inventario', help='Inventario: ' + ', '.join(categorias.SUBCATEGORIAS))
        parser.add_argument('subcategoria', help='Subcategoria que se les pone')
        parser.add_argument('--excepto', nargs='+', default=[], help='Productos que se dejan sin subcategoria')
        parser.add_argument('--si', action='store_true', help='Guardar los cambios (sin esto solo los muestra)')

    def handle(self, *args, inventario, subcategoria, excepto=(), si=False, **opciones):
        inventario = categorias.grupo(inventario) if str(inventario).strip().lower() in categorias.NOMBRES else None
        opciones_sub = categorias.SUBCATEGORIAS.get(inventario)
        if not opciones_sub:
            raise CommandError('Inventario no valido: usa ' + ', '.join(categorias.SUBCATEGORIAS))
        if subcategoria not in opciones_sub:
            raise CommandError(f'Subcategoria no valida para {categorias.NOMBRES[inventario]}: ' + ', '.join(opciones_sub))

        productos, status = get_documents_by_type('producto')
        if status != 200:
            raise CommandError(f'No se pudo leer la base ({status})')
        del_inventario = [p for p in productos if categorias.grupo(p.get('categoria')) == inventario]
        nombres = {slug(p.get('nombre')) for p in del_inventario}
        desconocidos = [n for n in excepto if slug(n) not in nombres]
        if desconocidos:
            raise CommandError(f'No hay en {categorias.NOMBRES[inventario]}: ' + ', '.join(desconocidos))
        saltar = {slug(n) for n in excepto}
        elegidos = sorted((p for p in del_inventario if not p.get('subcategoria') and slug(p.get('nombre')) not in saltar),
                          key=lambda p: slug(p.get('nombre')))
        if not elegidos:
            self.stdout.write('No hay productos sin subcategoria.')
            return

        todos, status = get_documents_by_type('movimiento')
        if status != 200:
            raise CommandError(f'No se pudieron leer los movimientos ({status})')
        cambios = [(p, [m for m in movimientos_de(p, productos, todos) if not m.get('subcategoria')]) for p in elegidos]
        nombre_sub = opciones_sub[subcategoria]
        self.stdout.write(f'Pasan a {categorias.NOMBRES[inventario]} > {nombre_sub}:')
        for p, movs in cambios:
            self.stdout.write(f'  {p["nombre"]}  ({len(movs)} movimientos)')
        if not si:
            self.stdout.write(f'{len(cambios)} productos. Nada guardado: revisa la lista y repite el comando con --si '
                              '(con --excepto "Nombre" dejas fuera los que no van)')
            return

        def poner(doc):
            if doc.get('subcategoria'):
                raise SinCambios()
            return {'subcategoria': subcategoria}

        errores = 0
        for p, movs in cambios:
            fallaron = 0
            for m in movs:
                cambio = {**{k: v for k, v in m.items() if not k.startswith('_')}, 'subcategoria': subcategoria}
                _, status = update_document(m['_id'], cambio, m['_rev'], 'movimiento')
                if status not in (200, 201):
                    fallaron += 1
                    self.stderr.write(f'  ERROR movimiento de "{p["nombre"]}" {m["_id"]}: {status}')
            errores += fallaron
            if fallaron:
                continue
            try:
                _, status = actualizar_con_reintento(p['_id'], 'producto', poner)
            except SinCambios:
                continue
            if status != 200:
                errores += 1
                self.stderr.write(f'  ERROR "{p["nombre"]}": {status}')
        if errores:
            raise CommandError(f'{errores} cambios no se pudieron guardar: vuelve a correr el comando (lo que ya se hizo no se repite)')
        self.stdout.write(self.style.SUCCESS(f'Listo: {len(cambios)} productos en {nombre_sub}.'))
