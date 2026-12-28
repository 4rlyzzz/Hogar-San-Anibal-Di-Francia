from datetime import datetime, timedelta

from django.core.management.base import BaseCommand, CommandError

from api import categorias, merch
from api.couchdb_service import (
    SinCambios,
    actualizar_con_reintento,
    delete_document,
    get_documents_by_type,
    slug,
    update_document,
)
from api.management.buscar import buscar_producto
from api.movimientos import _fecha_lote


class Command(BaseCommand):
    help = ('Cuando el registro inicial se hizo mal y se arreglo con una salida de todo y un ingreso nuevo: '
            'el registro inicial pasa a ser ese ingreso y la salida y el ingreso se borran. '
            'Ej: python manage.py corregir_inicial "Paracetamol", o --todos para buscarlos todos (sin --si solo muestra lo que cambiaria)')

    def add_arguments(self, parser):
        parser.add_argument('producto', nargs='?', help='Nombre del producto, como sale en la app')
        parser.add_argument('--todos', action='store_true',
                            help='Buscar todos los productos con este error (salida de todo y el ingreso nuevo, de la misma persona)')
        parser.add_argument('--de', dest='origen', help='Inventario: con un producto, si hay dos con ese nombre; con --todos, solo ese inventario')
        parser.add_argument('--excepto', nargs='+', default=[], help='Con --todos: productos que no se tocan')
        parser.add_argument('--minutos', type=int, default=60, help='Con --todos: maximo entre la salida y el ingreso (60)')
        parser.add_argument('--si', action='store_true', help='Guardar los cambios (sin esto solo los muestra)')

    def handle(self, *args, producto=None, todos=False, origen=None, excepto=(), minutos=60, si=False, **opciones):
        if bool(producto) == bool(todos):
            raise CommandError('Pon el nombre de un producto o --todos')
        movimientos, status = get_documents_by_type('movimiento')
        if status != 200:
            raise CommandError(f'No se pudieron leer los movimientos ({status})')
        por_producto = {}
        for m in sorted(movimientos, key=lambda m: str(m.get('creado', ''))):
            por_producto.setdefault(m.get('producto_id'), []).append(m)

        if producto:
            p, _ = buscar_producto(producto, origen)
            if self._especial(p):
                raise CommandError(f'"{p["nombre"]}" es de {categorias.nombre(p)}: este comando no sirve para ese inventario')
            movs = por_producto.get(p['_id'], [])
            malos = self._problemas(p, movs)
            if malos:
                self.stdout.write(f'Primeros movimientos de "{p["nombre"]}":')
                for m in movs[:5]:
                    tipo = 'Registro inicial' if m.get('inicial') else m.get('movimiento', '')
                    self.stdout.write(f'    {m.get("fecha", "")}  {tipo} {m.get("cantidad", "")}  saldo {m.get("saldo")}')
                raise CommandError('No se cambio nada: ' + '; '.join(malos))
            casos = [(p, movs)]
        else:
            productos, status = get_documents_by_type('producto')
            if status != 200:
                raise CommandError(f'No se pudo leer la base ({status})')
            productos = [p for p in productos if not self._especial(p)
                         and (not origen or categorias.grupo(p.get('categoria')) == categorias.grupo(origen))]
            nombres = {slug(p.get('nombre')) for p in productos}
            desconocidos = [n for n in excepto if slug(n) not in nombres]
            if desconocidos:
                raise CommandError('No hay productos con esos nombres: ' + ', '.join(desconocidos))
            saltar = {slug(n) for n in excepto}
            casos = [(p, por_producto.get(p['_id'], [])) for p in sorted(productos, key=lambda p: slug(p.get('nombre')))
                     if slug(p.get('nombre')) not in saltar]
            casos = [(p, movs) for p, movs in casos if not self._problemas(p, movs) and self._seguidos(movs, minutos)]
            if not casos:
                self.stdout.write('No hay productos con este error.')
                return

        for p, movs in casos:
            self._mostrar(p, movs)
        if not si:
            self.stdout.write(f'{len(casos)} productos. Nada guardado: revisa la lista y repite el comando con --si'
                              + (' (con --excepto "Nombre" dejas fuera los que no van)' if todos else ''))
            return

        fallaron = []
        for p, movs in casos:
            try:
                self._corregir(p, movs)
            except CommandError as e:
                fallaron.append(p['nombre'])
                self.stderr.write(f'  ERROR "{p["nombre"]}": {e}')
        if fallaron:
            raise CommandError(f'{len(fallaron)} no se pudieron corregir: ' + ', '.join(fallaron))
        self.stdout.write(self.style.SUCCESS(f'Listo: {len(casos)} productos corregidos.'))

    @staticmethod
    def _especial(p):
        return categorias.grupo(p.get('categoria')) == 'roperia' or merch.es_merch(p)

    @staticmethod
    def _seguidos(movs, minutos):
        salida, ingreso = movs[1], movs[2]
        try:
            espera = datetime.fromisoformat(ingreso['creado']) - datetime.fromisoformat(salida['creado'])
        except (KeyError, TypeError, ValueError):
            return False
        return timedelta(0) <= espera <= timedelta(minutes=minutos) and salida.get('usuario_id') == ingreso.get('usuario_id')

    def _mostrar(self, p, movs):
        inicial, salida, ingreso = movs[:3]
        unidad = p.get('unidad', '')
        self.stdout.write(f'"{p["nombre"]}" ({categorias.nombre(p)}), stock {p.get("cantidad")} {unidad}')
        self.stdout.write(f'  Registro inicial {inicial.get("fecha")}: +{inicial["cantidad"]} -> +{ingreso["cantidad"]} {unidad}'
                          + (f' (vence {ingreso["vence"]})' if ingreso.get('vence') else ''))
        self.stdout.write(f'  Se borra la salida  {salida.get("fecha")}: -{salida["cantidad"]} ({salida.get("responsable", "")})')
        self.stdout.write(f'  Se borra el ingreso {ingreso.get("fecha")}: +{ingreso["cantidad"]} ({ingreso.get("responsable", "")})')
        if movs[3:]:
            self.stdout.write(f'  Los {len(movs) - 3} movimientos de despues quedan igual')

    def _corregir(self, p, movs):
        inicial, salida, ingreso = movs[:3]
        lote_viejo = next(l for l in p.get('lotes') or [] if l.get('id') == inicial['loteId'])
        lote_nuevo = ingreso['loteId']
        etiqueta = _fecha_lote(lote_viejo.get('ingreso'))

        def producto_corregido(doc):
            lotes = [dict(l) for l in doc.get('lotes') or []]
            viejo = next((l for l in lotes if l.get('id') == inicial['loteId']), None)
            nuevo = next((l for l in lotes if l.get('id') == lote_nuevo), None)
            if viejo is None and nuevo and nuevo.get('ingreso') == lote_viejo.get('ingreso'):
                raise SinCambios()
            if not viejo or not nuevo or viejo.get('quedan'):
                raise CommandError('los lotes del producto cambiaron, no se guardo nada')
            nuevo.update(ingreso=viejo.get('ingreso'), origen=viejo.get('origen', ''))
            return {'lotes': [l for l in lotes if l is not viejo]}

        try:
            _, status = actualizar_con_reintento(p['_id'], 'producto', producto_corregido)
        except SinCambios:
            status = 200
        if status != 200:
            raise CommandError(f'no se pudo corregir el producto ({status}), no se cambio nada')

        errores = 0
        cambio = {**self._limpio(inicial), 'cantidad': ingreso['cantidad'], 'saldo': ingreso['cantidad'],
                  'loteId': lote_nuevo, 'vence': ingreso.get('vence')}
        errores += self._guardar(inicial, cambio)
        for m in movs[3:]:
            if any(u.get('id') == lote_nuevo for u in m.get('lotes') or []):
                lotes = [{**u, 'ingreso': etiqueta} if u.get('id') == lote_nuevo else u for u in m['lotes']]
                errores += self._guardar(m, {**self._limpio(m), 'lotes': lotes})
        for m in (salida, ingreso):
            _, status = delete_document(m['_id'], m['_rev'], 'movimiento')
            if status not in (200, 201):
                errores += 1
                self.stderr.write(f'  ERROR al borrar {m["_id"]}: {status}')
        if errores:
            raise CommandError(f'{errores} cambios no se pudieron guardar, revisa el historial del producto')
        self.stdout.write(f'  Corregido: "{p["nombre"]}"')

    @staticmethod
    def _problemas(p, movs):
        if len(movs) < 3:
            return [f'tiene {len(movs)} movimientos, no es el caso de registro inicial, salida e ingreso']
        inicial, salida, ingreso = movs[:3]
        lote = next((l for l in p.get('lotes') or [] if l.get('id') == inicial.get('loteId')), None)
        usados = salida.get('lotes') or []
        problemas = [
            (inicial.get('movimiento') == 'Ingreso' and inicial.get('inicial'), 'el primero no es el registro inicial'),
            (salida.get('movimiento') == 'Salida' and salida.get('saldo') == 0
             and salida.get('cantidad') == inicial.get('cantidad'), 'el segundo no es una salida de todo lo registrado'),
            (usados and all(u.get('id') == inicial.get('loteId') for u in usados), 'la salida no saco del lote del registro inicial'),
            (ingreso.get('movimiento') == 'Ingreso' and not ingreso.get('inicial') and ingreso.get('loteId')
             and not ingreso.get('para'), 'el tercero no es un ingreso'),
            (lote is not None and not lote.get('quedan'), 'el lote del registro inicial no esta vacio o ya no existe'),
            (any(l.get('id') == ingreso.get('loteId') for l in p.get('lotes') or []), 'el lote del ingreso ya no esta en el producto'),
        ]
        return [texto for bien, texto in problemas if not bien]

    @staticmethod
    def _limpio(doc):
        return {k: v for k, v in doc.items() if not k.startswith('_')}

    def _guardar(self, m, cambio):
        _, status = update_document(m['_id'], cambio, m['_rev'], 'movimiento')
        if status not in (200, 201):
            self.stderr.write(f'  ERROR en {m["_id"]}: {status}')
            return 1
        return 0
