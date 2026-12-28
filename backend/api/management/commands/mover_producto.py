from django.core.management.base import BaseCommand, CommandError

from api import categorias, merch
from api.couchdb_service import (
    create_document,
    delete_document,
    get_document_by_id,
    slug,
    update_document,
)
from api.management.buscar import buscar_producto, movimientos_de

ESPECIALES = ('roperia', merch.CATEGORIA)


class Command(BaseCommand):
    help = ('Pasa un producto (y todos sus movimientos) a otro inventario. '
            'Ej: python manage.py mover_producto "Ravel" --a higiene --subcategoria corporal '
            '(sin --si solo muestra lo que cambiaria)')

    def add_arguments(self, parser):
        parser.add_argument('producto', help='Nombre del producto, como sale en la app')
        parser.add_argument('--a', dest='destino', required=True, help='Inventario nuevo: ' + ', '.join(categorias.NOMBRES))
        parser.add_argument('--de', dest='origen', help='Inventario actual (solo si hay dos productos con ese nombre)')
        parser.add_argument('--subcategoria', default='', help='Subcategoria en el inventario nuevo (vacio: sin subcategoria)')
        parser.add_argument('--si', action='store_true', help='Guardar los cambios (sin esto solo los muestra)')

    def handle(self, *args, producto, destino, origen=None, subcategoria='', si=False, **opciones):
        destino = categorias.grupo(destino) if str(destino).strip().lower() in categorias.NOMBRES else None
        if not destino or destino in ESPECIALES:
            raise CommandError('Inventario nuevo no valido: usa ' + ', '.join(c for c in categorias.NOMBRES if c not in ESPECIALES))
        try:
            subcategoria = categorias.subcategoria(destino, subcategoria or None)
        except ValueError:
            opciones_sub = ', '.join(categorias.SUBCATEGORIAS.get(destino, {})) or 'ninguna'
            raise CommandError(f'Subcategoria no valida para {categorias.NOMBRES[destino]}: {opciones_sub}')

        viejo, productos = buscar_producto(producto, origen)
        de = categorias.grupo(viejo.get('categoria'))
        if de in ESPECIALES:
            raise CommandError(f'"{viejo["nombre"]}" es de {categorias.NOMBRES[de]}: esos productos no se pueden mover')
        if de == destino:
            raise CommandError(f'"{viejo["nombre"]}" ya esta en {categorias.NOMBRES[destino]}')
        nuevo_id = f'producto:{destino}:{slug(viejo["nombre"])}'

        ocupado = next((p for p in productos if p['_id'] == nuevo_id or (
            categorias.grupo(p.get('categoria')) == destino and slug(p.get('nombre')) == slug(viejo['nombre']))), None)
        if ocupado:
            raise CommandError(f'Ya hay un "{ocupado["nombre"]}" en {categorias.NOMBRES[destino]}: '
                               'mueve este con otro nombre o unelos desde la app')

        movimientos = movimientos_de(viejo, productos)
        self.stdout.write(f'"{viejo["nombre"]}": {categorias.NOMBRES[de]} -> {categorias.NOMBRES[destino]}'
                          + (f' ({categorias.SUBCATEGORIAS[destino][subcategoria]})' if subcategoria else ''))
        self.stdout.write(f'  stock: {viejo.get("cantidad")} {viejo.get("unidad", "")}, {len(movimientos)} movimientos')
        for m in sorted(movimientos, key=lambda m: str(m.get('creado', ''))):
            self.stdout.write(f'    {m.get("fecha", "")}  {m.get("movimiento", "")} {m.get("cantidad", "")}  ({m.get("responsable", "")})')
        if not si:
            self.stdout.write('Nada guardado. Para hacerlo, repite el comando con --si')
            return

        copia = {k: v for k, v in viejo.items() if not k.startswith('_')}
        copia.update(categoria=destino, subcategoria=subcategoria)
        _, status = create_document(copia, nuevo_id)
        if status not in (200, 201):
            raise CommandError(f'No se pudo crear el producto nuevo ({status}): no se cambio nada')

        nombre_destino = categorias.NOMBRES[destino]
        errores = 0
        for m in movimientos:
            cambio = {**{k: v for k, v in m.items() if not k.startswith('_')},
                      'producto_id': nuevo_id, 'categoria': nombre_destino}
            cambio.pop('subcategoria', None)
            if subcategoria:
                cambio['subcategoria'] = subcategoria
            _, status = update_document(m['_id'], cambio, m['_rev'], 'movimiento')
            if status not in (200, 201):
                errores += 1
                self.stderr.write(f'  ERROR movimiento {m["_id"]}: {status}')
        if errores:
            raise CommandError(f'{errores} movimientos no se pudieron cambiar. El producto viejo sigue ahi: '
                               'restaura el respaldo o corrige esos movimientos antes de borrarlo')

        actual, status = get_document_by_id(viejo['_id'], 'producto')
        if status != 200 or actual.get('_rev') != viejo['_rev']:
            raise CommandError('Alguien registro algo en el producto mientras se movia: el viejo no se borro. '
                               'Vuelve a correr el comando cuando nadie use la app')
        _, status = delete_document(viejo['_id'], viejo['_rev'], 'producto')
        if status not in (200, 201):
            raise CommandError(f'Todo se movio pero el producto viejo no se pudo borrar ({status}): borralo desde la app')
        self.stdout.write(self.style.SUCCESS(f'Listo: "{viejo["nombre"]}" y {len(movimientos)} movimientos estan en {nombre_destino}.'))
