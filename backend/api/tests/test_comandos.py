import io
import json
import tempfile
from pathlib import Path
from unittest import mock

from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import SimpleTestCase

from api.couchdb_service import DBS
from api.management.commands import exportar_couch
from api.management.commands.setup_couch import Command


class Respuesta:
    def __init__(self, data, status=200):
        self._data, self.status_code = data, status

    def json(self):
        return self._data


class CouchBases:
    def __init__(self):
        self.bases = {b: {} for b in DBS.values()}
        self.n = 0

    def poner(self, base, doc):
        self.n += 1
        self.bases[base][doc['_id']] = {**doc, '_rev': f'{self.n}-x'}

    def request(self, method, url, timeout=None, json=None, params=None):
        base, _, accion = url.split('/', 3)[3].partition('/')
        docs = self.bases[base]
        if accion == '_all_docs' and method == 'GET':
            filas = [{'id': i, 'key': i, 'value': {'rev': d['_rev']}, **({'doc': d} if params else {})} for i, d in sorted(docs.items())]
            return Respuesta({'rows': filas})
        if accion == '_all_docs':
            return Respuesta({'rows': [{'id': k, 'value': {'rev': docs[k]['_rev']}} if k in docs else {'key': k, 'error': 'not_found'}
                                       for k in json['keys']]})
        if accion == '_bulk_docs':
            resultado = []
            for doc in json['docs']:
                actual = docs.get(doc['_id'])
                if actual and actual['_rev'] != doc.get('_rev'):
                    resultado.append({'id': doc['_id'], 'error': 'conflict'})
                    continue
                if doc.get('_deleted'):
                    del docs[doc['_id']]
                else:
                    self.poner(base, {k: v for k, v in doc.items() if k != '_rev'})
                resultado.append({'id': doc['_id'], 'ok': True})
            return Respuesta(resultado, 201)
        return Respuesta({'error': 'not_found'}, 404)


class SetupCouchDatosTests(SimpleTestCase):
    def setUp(self):
        self.couch = CouchBases()
        self.cmd = Command(stdout=io.StringIO())
        self.cmd.admin = self.couch
        inv = DBS['producto']
        self.couch.poner(inv, {'_id': 'producto:alimentos:arroz', 'tipo': 'producto', 'nombre': 'Arroz', 'cantidad': 1})
        self.couch.poner(inv, {'_id': 'producto:alimentos:viejo', 'tipo': 'producto', 'nombre': 'Viejo', 'cantidad': 9})
        self.couch.poner(DBS['usuario'], {'_id': 'usuario:alan', 'tipo': 'usuario', 'usuario': 'alan'})
        self.datos = {'docs': [
            {'_id': 'producto:alimentos:arroz', '_rev': '99-otra', 'tipo': 'producto', 'nombre': 'Arroz', 'cantidad': 20},
            {'_id': 'producto:merchandising:polo', 'tipo': 'producto', 'nombre': 'Polo', 'cantidad': 5},
            {'_id': 'proveedor:textiles-sur', 'tipo': 'proveedor', 'nombre': 'Textiles Sur'},
            {'_id': 'algo', 'tipo': 'desconocido'},
        ]}

    def inventario(self):
        return {i: d['cantidad'] for i, d in self.couch.bases[DBS['producto']].items()}

    def test_sin_reemplazar_no_toca_lo_que_existe(self):
        self.cmd.cargar(self.datos)
        self.assertEqual(self.inventario(), {'producto:alimentos:arroz': 1, 'producto:alimentos:viejo': 9, 'producto:merchandising:polo': 5})
        self.assertIn('1 cargados, 1 ya existian', self.cmd.stdout.getvalue())
        self.assertIn('omitidos por tipo desconocido: 1', self.cmd.stdout.getvalue())

    def test_reemplazar_actualiza_y_agrega(self):
        self.cmd.cargar(self.datos, reemplazar=True)
        self.assertEqual(self.inventario(), {'producto:alimentos:arroz': 20, 'producto:alimentos:viejo': 9, 'producto:merchandising:polo': 5})
        self.assertIn('1 nuevos, 1 actualizados, 0 con error', self.cmd.stdout.getvalue())
        self.assertIn('proveedor:textiles-sur', self.couch.bases[DBS['proveedor']])

    def test_limpiar_deja_solo_el_archivo_y_los_usuarios(self):
        self.cmd.vaciar()
        self.cmd.cargar(self.datos)
        self.assertEqual(self.inventario(), {'producto:alimentos:arroz': 20, 'producto:merchandising:polo': 5})
        self.assertIn('usuario:alan', self.couch.bases[DBS['usuario']])

    def test_archivo_con_bom_o_mal_guardado(self):
        with tempfile.TemporaryDirectory() as carpeta:
            bom = Path(carpeta, 'bom.json')
            bom.write_text(json.dumps(self.datos), encoding='utf-8-sig')
            self.assertEqual(len(self.cmd.leer_datos(bom)['docs']), 4)
            utf16 = Path(carpeta, 'utf16.json')
            utf16.write_text(json.dumps(self.datos), encoding='utf-16')
            with self.assertRaisesMessage(CommandError, 'exportar_couch --archivo'):
                self.cmd.leer_datos(utf16)
            with self.assertRaisesMessage(CommandError, 'No existe'):
                self.cmd.leer_datos(Path(carpeta, 'no.json'))

    @mock.patch.dict('os.environ', {'COUCHDB_ADMIN_PASSWORD': 'x'})
    def test_opciones_sin_datos_o_sin_confirmar(self):
        with self.assertRaisesMessage(CommandError, 'van con --datos'):
            call_command('setup_couch', reemplazar=True, stdout=io.StringIO())
        with mock.patch('builtins.input', return_value='no'):
            with self.assertRaisesMessage(CommandError, 'Cancelado'):
                call_command('setup_couch', datos='x.json', limpiar=True, stdout=io.StringIO())


class ExportarCouchTests(SimpleTestCase):
    def test_archivo_sin_usuarios(self):
        couch = CouchBases()
        couch.poner(DBS['producto'], {'_id': 'producto:alimentos:arroz', 'tipo': 'producto', 'nombre': 'Ñandú café'})
        couch.poner(DBS['usuario'], {'_id': 'usuario:alan', 'tipo': 'usuario', 'clave': 'hash'})
        pedir = lambda metodo, url, **kw: (couch.request(metodo, url, **kw).json(), 200)
        with tempfile.TemporaryDirectory() as carpeta, mock.patch.object(exportar_couch, '_request', pedir):
            ruta = Path(carpeta, 'datos.json')
            call_command('exportar_couch', archivo=str(ruta), sin_usuarios=True, stderr=io.StringIO())
            docs = json.loads(ruta.read_text(encoding='utf-8'))['docs']
        self.assertEqual(docs, [{'_id': 'producto:alimentos:arroz', 'tipo': 'producto', 'nombre': 'Ñandú café'}])
