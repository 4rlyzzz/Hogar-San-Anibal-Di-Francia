"""Pone el mismo formato (mayusculas, espacios y medidas) a lo que ya esta guardado.

    python manage.py corregir_textos                      # muestra lo que cambiaria, sin guardar
    python manage.py corregir_textos --si                 # lo guarda
    python manage.py corregir_textos --excepto "Ravel"    # deja fuera esos productos

Corrige el nombre de los productos y, en los movimientos, la actividad, las observaciones, la nota y para quien es.
No cambia numeros, stock, fechas ni letras: "Clavulonico" o "9%" se corrigen a mano.
"""
import re

from django.core.management.base import BaseCommand, CommandError

from api import categorias, formato, merch
from api.couchdb_service import SinCambios, actualizar_con_reintento, get_documents_by_type, slug

FORMAS = {'tabletas': r'[ (]+(tabl?|tabs|tabletas?)\.?\)?$', 'cápsulas': r'[ (]+(caps?|c[aá]psulas?)\.?\)?$'}
CAMPOS_MERCH = {'nombreBase': formato.nombre, 'marca': formato.nombre, 'variante': formato.sin_gritar,
                'color': formato.nombre, 'presentacion': formato.sin_gritar}


def _sufijo(p):
    """Lo que la app agrega al nombre para distinguir tamaños ('bolsa 1 kg', 'en tabletas'): se queda como esta."""
    if not p.get('contenido'):
        opciones = [f"en {p.get('unidad')}", 'a granel']
    else:
        medida = 'L' if p.get('medida') == 'l' else p.get('medida')
        tamano = f"{float(p['contenido']):g} {medida}"
        opciones = [f"{p.get('envase')} {tamano}", tamano]
    nombre = p['nombre']
    largo = next((len(o) for o in opciones if nombre.lower().endswith(f' {o.lower()}')), 0)
    return nombre[len(nombre) - largo:] if largo else ''


def nombres_nuevos(p):
    """Los nombres que podria tener, el mejor primero: sin 'tabl.' y, si ese ya es de otro, con 'tabl.'"""
    sufijo = _sufijo(p)
    base = p['nombre'][:-len(sufijo)].strip() if sufijo else p['nombre']
    forma = FORMAS.get(p.get('unidad')) or FORMAS.get(p.get('medida'))
    corta = re.sub(forma, '', base, flags=re.I) if forma else base
    bases = [corta, base] if len(corta) > 1 else [base]
    return [f'{formato.nombre(b)} {sufijo}'.strip() for b in bases]


def cambios_merch(p):
    campos = {c: f(p[c]) for c, f in CAMPOS_MERCH.items() if p.get(c)}
    nuevo = {**p, **campos}
    con_presentacion = p.get('presentacion') and p['nombre'].lower().endswith(f" {p['presentacion'].lower()}")
    campos['nombre'] = merch.con_presentacion(nuevo) if con_presentacion else merch.nombre_completo(nuevo)
    return {c: v for c, v in campos.items() if v != p.get(c)}


def cambios_movimiento(m):
    cambios = {c: formato.texto(m[c]) for c in ('actividad', 'observaciones', 'nota') if isinstance(m.get(c), str) and m[c]}
    if isinstance(m.get('para'), list):
        cambios['para'] = [formato.persona(n) for n in m['para']]
    return {c: v for c, v in cambios.items() if v != m[c]}


class Command(BaseCommand):
    help = 'Pone el mismo formato a los nombres y textos ya guardados (sin --si solo muestra lo que cambiaria)'

    def add_arguments(self, parser):
        parser.add_argument('--excepto', nargs='+', default=[], help='Productos que no se tocan')
        parser.add_argument('--si', action='store_true', help='Guardar los cambios (sin esto solo los muestra)')

    def _leer(self, tipo):
        docs, status = get_documents_by_type(tipo)
        if status != 200:
            raise CommandError(f'No se pudo leer la base ({status})')
        return docs

    def _productos(self, productos, excepto):
        """[(producto, cambios)] y los que quedarian con el nombre de otro: [(producto, nombre)]"""
        clave = lambda p, nombre: (categorias.grupo(p.get('categoria')), slug(nombre))
        usados = {}
        for p in productos:
            usados.setdefault(clave(p, p.get('nombre')), set()).add(p['_id'])
        cambios, repetidos = [], []
        for p in sorted(productos, key=lambda p: slug(p.get('nombre'))):
            # el nombre de la ropa sale de la prenda y la talla
            if not p.get('nombre') or categorias.grupo(p.get('categoria')) == 'roperia' or slug(p['nombre']) in excepto:
                continue
            if merch.es_merch(p):
                if not p.get('nombreBase') or not p.get('tipoMerch'):
                    continue
                opciones = [cambios_merch(p)]
            else:
                opciones = [{'nombre': n} if n != p['nombre'] else {} for n in nombres_nuevos(p)]
            libre = next((o for o in opciones if not usados.get(clave(p, o.get('nombre', p['nombre'])), set()) - {p['_id']}), None)
            if libre is None:
                repetidos.append((p, opciones[0].get('nombre', p['nombre'])))
            elif libre:
                usados.setdefault(clave(p, libre.get('nombre', p['nombre'])), set()).add(p['_id'])
                cambios.append((p, libre))
        return cambios, repetidos

    def _guardar(self, doc, tipo, cambios):
        def cambiar(actual):
            # si alguien lo cambio mientras tanto, se deja como esta
            if any(actual.get(c) != doc.get(c) for c in cambios):
                raise SinCambios()
            if tipo == 'producto' and 'nombre' in cambios:
                # el nombre viejo queda en 'unidos': asi se reconocen sus movimientos
                return {**cambios, 'unidos': list(dict.fromkeys([*(actual.get('unidos') or []), actual['nombre']]))}
            return cambios
        try:
            _, status = actualizar_con_reintento(doc['_id'], tipo, cambiar)
        except SinCambios:
            status = 409
        if status != 200:
            self.stderr.write(f'  ERROR "{doc.get("nombre") or doc.get("insumo")}": {status}')
        return status == 200

    def handle(self, *args, excepto=(), si=False, **opciones):
        productos = self._leer('producto')
        excepto = {slug(n) for n in excepto}
        faltan = excepto - {slug(p.get('nombre')) for p in productos}
        if faltan:
            raise CommandError('No hay productos con ese nombre: ' + ', '.join(sorted(faltan)))
        de_productos, repetidos = self._productos(productos, excepto)
        de_movimientos = [(m, c) for m in self._leer('movimiento') if (c := cambios_movimiento(m))]

        if de_productos:
            self.stdout.write('PRODUCTOS')
        for p, c in de_productos:
            self.stdout.write(f'  [{categorias.nombre(p)}] "{p["nombre"]}" -> "{c.get("nombre", p["nombre"])}"')
        # el mismo texto se repite en muchos movimientos: se muestra una vez
        textos = {}
        for m, c in de_movimientos:
            for campo, v in c.items():
                antes, despues = (', '.join(map(str, x)) if isinstance(x, list) else x for x in (m[campo], v))
                textos[(campo, antes, despues)] = textos.get((campo, antes, despues), 0) + 1
        if textos:
            self.stdout.write('MOVIMIENTOS')
        for (campo, antes, despues), n in sorted(textos.items()):
            self.stdout.write(f'  {campo}: "{antes}" -> "{despues}"' + (f'  ({n} veces)' if n > 1 else ''))
        if repetidos:
            self.stdout.write('NO SE CAMBIAN (quedarian con el nombre de otro producto: revisa si hay que unirlos en la app)')
        for p, nombre in repetidos:
            self.stdout.write(f'  [{categorias.nombre(p)}] "{p["nombre"]}" -> "{nombre}"')

        resumen = f'{len(de_productos)} productos y {len(de_movimientos)} movimientos'
        if not de_productos and not de_movimientos:
            self.stdout.write('No hay nada que corregir.')
            return
        if not si:
            self.stdout.write(f'{resumen} por corregir. Nada guardado: revisa la lista y repite el comando con --si')
            return
        bien = [self._guardar(p, 'producto', c) for p, c in de_productos] + [self._guardar(m, 'movimiento', c) for m, c in de_movimientos]
        if not all(bien):
            raise CommandError(f'{bien.count(False)} no se pudieron cambiar: vuelve a correr el comando (lo que ya se hizo no se repite)')
        self.stdout.write(self.style.SUCCESS(f'Listo: {resumen} corregidos.'))
