from django.core.management.base import BaseCommand, CommandError

from api import categorias, merch
from api.couchdb_service import (
    SinCambios,
    actualizar_con_reintento,
    delete_document,
    get_documents_by_type,
    update_document,
)
from api.management.buscar import buscar_producto
from api.movimientos import _fecha_lote


class Command(BaseCommand):
    help = ('Cuando el registro inicial se hizo mal y se arreglo con una salida de todo y un ingreso nuevo: '
            'el registro inicial pasa a ser ese ingreso y la salida y el ingreso se borran. '
            'Ej: python manage.py corregir_inicial "Paracetamol" (sin --si solo muestra lo que cambiaria)')

    def add_arguments(self, parser):
        parser.add_argument('producto', help='Nombre del producto, como sale en la app')
        parser.add_argument('--de', dest='origen', help='Inventario (solo si hay dos productos con ese nombre)')
        parser.add_argument('--si', action='store_true', help='Guardar los cambios (sin esto solo los muestra)')

    def handle(self, *args, producto, origen=None, si=False, **opciones):
        p, _ = buscar_producto(producto, origen)
        if categorias.grupo(p.get('categoria')) == 'roperia' or merch.es_merch(p):
            raise CommandError(f'"{p["nombre"]}" es de {categorias.nombre(p)}: este comando no sirve para ese inventario')

        todos, status = get_documents_by_type('movimiento')
        if status != 200:
            raise CommandError(f'No se pudieron leer los movimientos ({status})')
        movs = sorted((m for m in todos if m.get('producto_id') == p['_id']), key=lambda m: str(m.get('creado', '')))
        inicial, salida, ingreso = self._revisar(p, movs)
        resto = movs[3:]

        unidad = p.get('unidad', '')
        self.stdout.write(f'"{p["nombre"]}" ({categorias.nombre(p)}), stock {p.get("cantidad")} {unidad}')
        self.stdout.write(f'  Registro inicial {inicial.get("fecha")}: +{inicial["cantidad"]} -> +{ingreso["cantidad"]} {unidad}'
                          + (f' (vence {ingreso["vence"]})' if ingreso.get('vence') else ''))
        self.stdout.write(f'  Se borra la salida  {salida.get("fecha")}: -{salida["cantidad"]} ({salida.get("responsable", "")})')
        self.stdout.write(f'  Se borra el ingreso {ingreso.get("fecha")}: +{ingreso["cantidad"]} ({ingreso.get("responsable", "")})')
        if resto:
            self.stdout.write(f'  Los {len(resto)} movimientos de despues quedan igual')
        if not si:
            self.stdout.write('Nada guardado. Para hacerlo, repite el comando con --si')
            return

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
                raise CommandError('Los lotes del producto cambiaron: no se guardo nada')
            nuevo.update(ingreso=viejo.get('ingreso'), origen=viejo.get('origen', ''))
            return {'lotes': [l for l in lotes if l is not viejo]}

        try:
            _, status = actualizar_con_reintento(p['_id'], 'producto', producto_corregido)
        except SinCambios:
            status = 200
        if status != 200:
            raise CommandError(f'No se pudo corregir el producto ({status}): no se cambio nada')

        errores = 0
        cambio = {**self._limpio(inicial), 'cantidad': ingreso['cantidad'], 'saldo': ingreso['cantidad'],
                  'loteId': lote_nuevo, 'vence': ingreso.get('vence')}
        errores += self._guardar(inicial, cambio)
        for m in resto:
            if any(u.get('id') == lote_nuevo for u in m.get('lotes') or []):
                lotes = [{**u, 'ingreso': etiqueta} if u.get('id') == lote_nuevo else u for u in m['lotes']]
                errores += self._guardar(m, {**self._limpio(m), 'lotes': lotes})
        for m in (salida, ingreso):
            _, status = delete_document(m['_id'], m['_rev'], 'movimiento')
            if status not in (200, 201):
                errores += 1
                self.stderr.write(f'  ERROR al borrar {m["_id"]}: {status}')
        if errores:
            raise CommandError(f'{errores} cambios no se pudieron guardar: revisa el historial del producto')
        self.stdout.write(self.style.SUCCESS(f'Listo: "{p["nombre"]}" queda con su registro inicial de {ingreso["cantidad"]} {unidad}.'))

    def _revisar(self, p, movs):
        if len(movs) < 3:
            raise CommandError(f'"{p["nombre"]}" tiene {len(movs)} movimientos: no es el caso de registro inicial, salida e ingreso')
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
        malos = [texto for bien, texto in problemas if not bien]
        if malos:
            self.stdout.write(f'Primeros movimientos de "{p["nombre"]}":')
            for m in movs[:5]:
                tipo = 'Registro inicial' if m.get('inicial') else m.get('movimiento', '')
                self.stdout.write(f'    {m.get("fecha", "")}  {tipo} {m.get("cantidad", "")}  saldo {m.get("saldo")}')
            raise CommandError('No se cambio nada: ' + '; '.join(malos))
        return inicial, salida, ingreso


    @staticmethod
    def _limpio(doc):
        return {k: v for k, v in doc.items() if not k.startswith('_')}

    def _guardar(self, m, cambio):
        _, status = update_document(m['_id'], cambio, m['_rev'], 'movimiento')
        if status not in (200, 201):
            self.stderr.write(f'  ERROR en {m["_id"]}: {status}')
            return 1
        return 0
