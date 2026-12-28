import sys
from pathlib import Path

from django.core.management.base import BaseCommand, CommandError

from api.couchdb_service import create_document, get_documents_by_type, nombre_propio, slug
from api.views import DatoInvalido, _completo, _ahora, _residente_desde


class Command(BaseCommand):
    help = ('Carga los niños de Ropería > Tallas desde un txt: una linea "GRUPO:" y debajo un nombre completo por linea '
            '(las dos ultimas palabras son los apellidos; con "Nombres / Apellidos" se separan a mano). '
            'Los que ya estan en su grupo no se tocan. '
            'Ej: python manage.py cargar_ninos ninos.txt, o con "-" lo lee de la entrada (sin --si solo muestra lo que cargaria)')

    def add_arguments(self, parser):
        parser.add_argument('archivo', help='Ruta del txt, o - para leerlo de la entrada')
        parser.add_argument('--si', action='store_true', help='Guardar (sin esto solo muestra lo que cargaria)')

    def handle(self, *args, archivo, si=False, **opciones):
        try:
            crudo = sys.stdin.buffer.read() if archivo == '-' else Path(archivo).read_bytes()
        except OSError as e:
            raise CommandError(f'No se pudo leer {archivo}: {e}')
        try:
            texto = crudo.decode('utf-8-sig')
        except UnicodeDecodeError:
            texto = crudo.decode('cp1252')

        ninos = self._leer(texto)
        if not ninos:
            raise CommandError('El archivo no tiene niños: pon "GRUPO:" y debajo un nombre por linea')

        existentes, status = get_documents_by_type('residente')
        if status == 404:
            existentes = []
        elif status != 200:
            raise CommandError(f'No se pudo leer la base ({status})')
        ya = {(slug(_completo(d)), slug(d.get('casa'))): d for d in existentes}
        por_nombre = {}
        for d in existentes:
            por_nombre.setdefault(slug(_completo(d)), []).append(d.get('casa'))

        nuevos = []
        for doc in ninos:
            clave = (slug(_completo(doc)), slug(doc['casa']))
            otros = [c for c in por_nombre.get(clave[0], []) if slug(c) != clave[1]]
            if clave in ya:
                self.stdout.write(f'  ya esta   {doc["casa"]}: {doc["nombre"]} | {doc["apellidos"]}')
            else:
                nuevos.append(doc)
                self.stdout.write(f'  se agrega {doc["casa"]}: {doc["nombre"]} | {doc["apellidos"]}'
                                  + (f'  (OJO: tambien esta en {", ".join(otros)})' if otros else ''))
        grupos = {}
        for doc in ninos:
            grupos[doc['casa']] = grupos.get(doc['casa'], 0) + 1
        self.stdout.write(', '.join(f'{g}: {n}' for g, n in grupos.items()) + f' · {len(nuevos)} por agregar')
        if not nuevos:
            return
        if not si:
            self.stdout.write('Nada guardado. Revisa nombres y apellidos (lo que va antes y despues de "|") y repite con --si')
            return

        errores = 0
        for doc in nuevos:
            doc.update(tipo='residente', creadoPor='', creado=_ahora())
            _, status = create_document(doc, f"residente:{slug(doc['casa'])}:{slug(_completo(doc))}")
            if status not in (200, 201):
                errores += 1
                self.stderr.write(f'  ERROR {doc["nombre"]} {doc["apellidos"]}: {status}')
        if errores:
            raise CommandError(f'{errores} no se pudieron agregar: vuelve a correr el comando (los que ya estan no se repiten)')
        self.stdout.write(self.style.SUCCESS(f'Listo: {len(nuevos)} niños agregados en Tallas.'))

    def _leer(self, texto):
        ninos, casa, vistos = [], None, set()
        for numero, linea in enumerate(texto.splitlines(), 1):
            linea = ' '.join(linea.split())
            if not linea:
                continue
            if linea.endswith(':'):
                casa = nombre_propio(linea[:-1])
                continue
            if casa is None:
                raise CommandError(f'Linea {numero}: falta el grupo antes ("ANGELITOS:")')
            if '/' in linea:
                nombre, _, apellidos = (p.strip() for p in linea.partition('/'))
            else:
                palabras = linea.split()
                if len(palabras) < 3:
                    raise CommandError(f'Linea {numero}: "{linea}" necesita nombre y dos apellidos, o "Nombres / Apellidos"')
                nombre, apellidos = ' '.join(palabras[:-2]), ' '.join(palabras[-2:])
            try:
                doc = _residente_desde({'nombre': nombre, 'apellidos': apellidos, 'casa': casa})
            except DatoInvalido as e:
                raise CommandError(f'Linea {numero}: {e}')
            clave = (slug(_completo(doc)), slug(doc['casa']))
            if clave in vistos:
                raise CommandError(f'Linea {numero}: "{linea}" esta dos veces en {casa}')
            vistos.add(clave)
            ninos.append(doc)
        return ninos
