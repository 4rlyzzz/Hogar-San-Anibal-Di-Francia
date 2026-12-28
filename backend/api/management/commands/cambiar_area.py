from django.core.cache import cache
from django.core.management.base import BaseCommand, CommandError

from api.couchdb_service import actualizar_con_reintento, get_documents_by_type, slug
from api.views import _leer_area

AREAS = ('Almacén', 'Asistencia social', 'Cocina', 'Dirección', 'Limpieza', 'Medicina', 'Secretaría', 'Terapia', 'Voluntario')


class Command(BaseCommand):
    help = ('Cambia el area de una cuenta sin dejarlo en la actividad de nadie. '
            'Ej: python manage.py cambiar_area Elizabeth secretaria (sin --si solo muestra lo que cambiaria)')

    def add_arguments(self, parser):
        parser.add_argument('cuenta', help='Nombre o usuario de la cuenta')
        parser.add_argument('area', help='Area nueva (sin tildes tambien vale: secretaria)')
        parser.add_argument('--si', action='store_true', help='Guardar el cambio (sin esto solo lo muestra)')

    def handle(self, *args, cuenta, area, si=False, **opciones):
        cuentas, status = get_documents_by_type('usuario')
        if status != 200:
            raise CommandError(f'No se pudo leer la base ({status})')
        encontradas = [c for c in cuentas if slug(cuenta) in (slug(c.get('nombre')), slug(c.get('usuario')))]
        if len(encontradas) != 1:
            raise CommandError(f'No hay una cuenta "{cuenta}"' if not encontradas else
                               f'Hay {len(encontradas)} cuentas "{cuenta}": usa su usuario')
        c = encontradas[0]

        conocidas = [*AREAS, *(x.get('area') for x in cuentas if x.get('area'))]
        nueva = next((a for a in conocidas if slug(a) == slug(area)), None)
        if nueva is None:
            nueva, error = _leer_area(area)
            if error:
                raise CommandError(error)
        if c.get('area') == nueva:
            self.stdout.write(f'"{c.get("nombre")}" ya es de {nueva}.')
            return
        self.stdout.write(f'"{c.get("nombre")}" (usuario {c.get("usuario")}): {c.get("area") or "sin area"} -> {nueva}')
        if not si:
            self.stdout.write('Nada guardado. Para hacerlo, repite el comando con --si')
            return

        _, status = actualizar_con_reintento(c['_id'], 'usuario', lambda doc: {'area': nueva})
        if status != 200:
            raise CommandError(f'No se pudo guardar ({status})')
        cache.delete(f"couch_user:{c['_id']}")
        self.stdout.write(self.style.SUCCESS(f'Listo: "{c.get("nombre")}" es de {nueva}.'))
