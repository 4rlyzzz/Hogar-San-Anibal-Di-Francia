import os
import tempfile
from io import StringIO

from django.core.management import call_command
from django.core.management.base import CommandError

from .base import PruebaAPI


def correr(*args):
    salida = StringIO()
    call_command(*args, stdout=salida, stderr=StringIO())
    return salida.getvalue()


class MoverProductoTests(PruebaAPI):
    def setUp(self):
        super().setUp()
        self.ravel = self.crear_producto('Ravel', 'salud', 'tabletas', cantidad=30, subcategoria='medicamentos',
                                         lotes=[self.lote(1, 30)], unidos=['Ravell'])
        base = {'categoria': 'Salud', 'insumo': 'Ravel', 'subcategoria': 'medicamentos', 'responsable': 'Ruth'}
        self.m1 = self.couch.poner('movimiento', {**base, 'producto_id': self.ravel['_id'], 'movimiento': 'Ingreso',
                                                  'cantidad': 40, 'creado': '2026-12-01T10:00:00+00:00'})
        self.m2 = self.couch.poner('movimiento', {**base, 'producto_id': self.ravel['_id'], 'movimiento': 'Salida',
                                                  'cantidad': 10, 'creado': '2026-12-02T10:00:00+00:00'})
        self.unido = self.couch.poner('movimiento', {**base, 'insumo': 'Ravell', 'producto_id': 'producto:salud:ravell',
                                                     'movimiento': 'Ingreso', 'cantidad': 5})
        self.otro = self.couch.poner('movimiento', {**base, 'insumo': 'Paracetamol', 'producto_id': 'producto:salud:paracetamol',
                                                    'movimiento': 'Ingreso', 'cantidad': 5})

    def test_sin_si_no_cambia_nada(self):
        texto = correr('mover_producto', 'ravel', '--a', 'Higiene', '--subcategoria', 'corporal')
        self.assertIn('Salud -> Higiene (Higiene corporal)', texto)
        self.assertIn('3 movimientos', texto)
        self.assertIsNotNone(self.couch.leer('producto', self.ravel['_id']))
        self.assertEqual(self.couch.leer('movimiento', self.m1['_id'])['categoria'], 'Salud')

    def test_mueve_el_producto_y_sus_movimientos(self):
        correr('mover_producto', 'Ravel', '--a', 'higiene', '--subcategoria', 'corporal', '--si')
        self.assertIsNone(self.couch.leer('producto', self.ravel['_id']))
        nuevo = self.couch.leer('producto', 'producto:higiene:ravel')
        self.assertEqual((nuevo['categoria'], nuevo['subcategoria'], nuevo['cantidad'], nuevo['lotes'], nuevo['unidos']),
                         ('higiene', 'corporal', 30, self.ravel['lotes'], ['Ravell']))
        for m in (self.m1, self.m2, self.unido):
            doc = self.couch.leer('movimiento', m['_id'])
            self.assertEqual((doc['categoria'], doc['subcategoria']), ('Higiene', 'corporal'))
        self.assertEqual(self.couch.leer('movimiento', self.m1['_id'])['producto_id'], 'producto:higiene:ravel')
        self.assertEqual(self.couch.leer('movimiento', self.otro['_id'])['categoria'], 'Salud')

    def test_sin_subcategoria_la_quita(self):
        correr('mover_producto', 'Ravel', '--a', 'limpieza', '--si')
        self.assertIsNone(self.couch.leer('producto', 'producto:limpieza:ravel')['subcategoria'])
        self.assertNotIn('subcategoria', self.couch.leer('movimiento', self.m1['_id']))

    def test_rechazos(self):
        for args in (('--a', 'roperia'), ('--a', 'higiene', '--subcategoria', 'medicamentos'), ('--a', 'salud'), ('--a', 'nada')):
            with self.subTest(args), self.assertRaises(CommandError):
                correr('mover_producto', 'Ravel', *args, '--si')
        with self.assertRaises(CommandError):
            correr('mover_producto', 'Nadie', '--a', 'higiene')
        self.crear_producto('Ravel', 'higiene', 'tabletas')
        with self.assertRaisesMessage(CommandError, 'Hay 2 productos'):
            correr('mover_producto', 'Ravel', '--a', 'limpieza')
        with self.assertRaisesMessage(CommandError, 'Ya hay un "Ravel" en Higiene'):
            correr('mover_producto', 'Ravel', '--de', 'salud', '--a', 'higiene', '--si')
        self.assertEqual(self.couch.leer('movimiento', self.m1['_id'])['categoria'], 'Salud')


class CorregirInicialTests(PruebaAPI):
    def setUp(self):
        super().setUp()
        self.p = self.crear_producto('Paracetamol', 'salud', 'tabletas', cantidad=78, lotes=[
            {**self.lote(100, 0, vence='2026-01-01', ingreso='2026-12-15T16:48:00+00:00'), 'cantidad': 180},
            {**self.lote(200, 78, vence='2027-06-30', ingreso='2026-12-21T17:36:00+00:00'), 'cantidad': 88},
        ])
        base = {'producto_id': self.p['_id'], 'categoria': 'Salud', 'insumo': 'Paracetamol', 'unidad': 'tabletas'}
        self.inicial = self.couch.poner('movimiento', {**base, 'movimiento': 'Ingreso', 'inicial': True, 'cantidad': 180,
                                                       'loteId': 100, 'vence': '2026-01-01', 'saldo': 180,
                                                       'fecha': '15 dic 11:48', 'creado': '2026-12-15T16:48:00+00:00'})
        self.salida = self.couch.poner('movimiento', {**base, 'movimiento': 'Salida', 'cantidad': 180, 'saldo': 0,
                                                      'lotes': [{'id': 100, 'ingreso': '15 dic', 'cantidad': 180}],
                                                      'fecha': '21 dic 12:33', 'creado': '2026-12-21T17:33:00+00:00'})
        self.ingreso = self.couch.poner('movimiento', {**base, 'movimiento': 'Ingreso', 'cantidad': 88, 'loteId': 200,
                                                       'vence': '2027-06-30', 'saldo': 88,
                                                       'fecha': '21 dic 12:36', 'creado': '2026-12-21T17:36:00+00:00'})
        self.despues = self.couch.poner('movimiento', {**base, 'movimiento': 'Salida', 'cantidad': 10, 'saldo': 78,
                                                       'lotes': [{'id': 200, 'ingreso': '21 dic', 'cantidad': 10}],
                                                       'creado': '2026-12-22T10:00:00+00:00'})

    def test_sin_si_no_cambia_nada(self):
        texto = correr('corregir_inicial', 'paracetamol')
        self.assertIn('+180 -> +88', texto)
        self.assertEqual(len(self.couch.todos('movimiento')), 4)

    def test_corrige(self):
        correr('corregir_inicial', 'Paracetamol', '--si')
        self.assertIsNone(self.couch.leer('movimiento', self.salida['_id']))
        self.assertIsNone(self.couch.leer('movimiento', self.ingreso['_id']))
        inicial = self.couch.leer('movimiento', self.inicial['_id'])
        self.assertEqual((inicial['cantidad'], inicial['saldo'], inicial['loteId'], inicial['vence'], inicial['inicial']),
                         (88, 88, 200, '2027-06-30', True))
        producto = self.couch.leer('producto', self.p['_id'])
        self.assertEqual(producto['cantidad'], 78)
        self.assertEqual([(l['id'], l['ingreso'], l['quedan']) for l in producto['lotes']],
                         [(200, '2026-12-15T16:48:00+00:00', 78)])
        self.assertEqual(self.couch.leer('movimiento', self.despues['_id'])['lotes'][0]['ingreso'], '15 dic')
        with self.assertRaises(CommandError):
            correr('corregir_inicial', 'Paracetamol', '--si')

    def test_no_toca_si_no_es_el_caso(self):
        self.couch.base('movimiento')[self.salida['_id']]['cantidad'] = 100
        with self.assertRaisesMessage(CommandError, 'el segundo no es una salida de todo'):
            correr('corregir_inicial', 'Paracetamol', '--si')
        self.assertEqual(len(self.couch.todos('movimiento')), 4)
        self.assertEqual(len(self.couch.leer('producto', self.p['_id'])['lotes']), 2)


class CorregirTodosTests(PruebaAPI):
    def caso(self, nombre, salida_creada='2026-12-21T17:33:00+00:00', quien_sale='usuario:ruth'):
        p = self.crear_producto(nombre, 'salud', 'tabletas', cantidad=88, lotes=[
            {**self.lote(100, 0, ingreso='2026-12-15T16:48:00+00:00'), 'cantidad': 180},
            {**self.lote(200, 88, ingreso='2026-12-21T17:36:00+00:00'), 'cantidad': 88},
        ])
        base = {'producto_id': p['_id'], 'categoria': 'Salud', 'insumo': nombre, 'usuario_id': 'usuario:ruth'}
        self.couch.poner('movimiento', {**base, 'movimiento': 'Ingreso', 'inicial': True, 'cantidad': 180, 'loteId': 100,
                                        'saldo': 180, 'creado': '2026-12-15T16:48:00+00:00'})
        self.couch.poner('movimiento', {**base, 'movimiento': 'Salida', 'cantidad': 180, 'saldo': 0, 'usuario_id': quien_sale,
                                        'lotes': [{'id': 100, 'cantidad': 180}], 'creado': salida_creada})
        self.couch.poner('movimiento', {**base, 'movimiento': 'Ingreso', 'cantidad': 88, 'loteId': 200, 'saldo': 88,
                                        'creado': '2026-12-21T17:36:00+00:00'})
        return p

    def setUp(self):
        super().setUp()
        self.uno = self.caso('Ibuprofeno')
        self.dos = self.caso('Amoxicilina')
        self.lejos = self.caso('Gasas', salida_creada='2026-12-20T10:00:00+00:00')
        self.otra = self.caso('Alcohol', quien_sale='usuario:elizabeth')
        self.bien = self.crear_producto('Paracetamol', 'salud', 'tabletas', cantidad=10, lotes=[self.lote(1, 10)])
        self.couch.poner('movimiento', {'producto_id': self.bien['_id'], 'movimiento': 'Ingreso', 'inicial': True,
                                        'cantidad': 10, 'loteId': 1, 'saldo': 10, 'creado': '2026-12-01T10:00:00+00:00'})

    def movimientos(self, p):
        return [m for m in self.couch.todos('movimiento') if m['producto_id'] == p['_id']]

    def test_sin_si_solo_lista_los_que_tienen_el_error(self):
        texto = correr('corregir_inicial', '--todos')
        self.assertIn('"Amoxicilina"', texto)
        self.assertIn('"Ibuprofeno"', texto)
        for nombre in ('Gasas', 'Alcohol', 'Paracetamol'):
            self.assertNotIn(nombre, texto)
        self.assertIn('2 productos', texto)
        self.assertEqual(len(self.movimientos(self.uno)), 3)

    def test_corrige_todos_menos_los_excluidos(self):
        correr('corregir_inicial', '--todos', '--excepto', 'amoxicilina', '--si')
        self.assertEqual([(m['cantidad'], m['saldo']) for m in self.movimientos(self.uno)], [(88, 88)])
        self.assertEqual(len(self.movimientos(self.dos)), 3)
        self.assertEqual(len(self.movimientos(self.lejos)), 3)
        self.assertIn('Amoxicilina', correr('corregir_inicial', '--todos'))
        self.assertIn('Gasas', correr('corregir_inicial', '--todos', '--minutos', '2000'))

    def test_pide_producto_o_todos(self):
        for args in ((), ('Ibuprofeno', '--todos'), ('--todos', '--excepto', 'Nadie')):
            with self.subTest(args), self.assertRaises(CommandError):
                correr('corregir_inicial', *args)


class PonerSubcategoriaTests(PruebaAPI):
    def setUp(self):
        super().setUp()
        self.sin = self.crear_producto('Ibuprofeno', 'salud', 'tabletas', subcategoria=None)
        self.ravel = self.crear_producto('Ravel', 'salud', 'unidades')
        self.farmacia = self.crear_producto('Gasas', 'salud', 'unidades', subcategoria='farmacia')
        self.arroz = self.crear_producto('Arroz', 'alimentos', 'kg')
        base = {'categoria': 'Salud', 'movimiento': 'Ingreso', 'cantidad': 1}
        self.m1 = self.couch.poner('movimiento', {**base, 'producto_id': self.sin['_id'], 'insumo': 'Ibuprofeno'})
        self.m2 = self.couch.poner('movimiento', {**base, 'producto_id': self.ravel['_id'], 'insumo': 'Ravel'})
        self.m3 = self.couch.poner('movimiento', {**base, 'producto_id': self.farmacia['_id'], 'insumo': 'Gasas', 'subcategoria': 'farmacia'})

    def test_sin_si_no_cambia_nada(self):
        texto = correr('poner_subcategoria', 'salud', 'medicamentos', '--excepto', 'ravel')
        self.assertIn('Ibuprofeno  (1 movimientos)', texto)
        self.assertNotIn('Ravel', texto)
        self.assertNotIn('Gasas', texto)
        self.assertIsNone(self.couch.leer('producto', self.sin['_id'])['subcategoria'])

    def test_pone_la_subcategoria(self):
        correr('poner_subcategoria', 'Salud', 'medicamentos', '--excepto', 'Ravel', '--si')
        self.assertEqual(self.couch.leer('producto', self.sin['_id'])['subcategoria'], 'medicamentos')
        self.assertEqual(self.couch.leer('movimiento', self.m1['_id'])['subcategoria'], 'medicamentos')
        self.assertNotIn('subcategoria', self.couch.leer('producto', self.ravel['_id']))
        self.assertNotIn('subcategoria', self.couch.leer('movimiento', self.m2['_id']))
        self.assertEqual(self.couch.leer('producto', self.farmacia['_id'])['subcategoria'], 'farmacia')
        self.assertNotIn('subcategoria', self.couch.leer('producto', self.arroz['_id']))
        self.assertIn('No hay productos sin subcategoria', correr('poner_subcategoria', 'salud', 'medicamentos', '--excepto', 'Ravel'))

    def test_si_falla_un_movimiento_el_producto_queda_para_otra_vez(self):
        self.couch.fallas[('PUT', 'casa_movimientos')] = 500
        with self.assertRaises(CommandError):
            correr('poner_subcategoria', 'salud', 'medicamentos', '--excepto', 'Ravel', '--si')
        self.assertIsNone(self.couch.leer('producto', self.sin['_id'])['subcategoria'])
        del self.couch.fallas[('PUT', 'casa_movimientos')]
        correr('poner_subcategoria', 'salud', 'medicamentos', '--excepto', 'Ravel', '--si')
        self.assertEqual(self.couch.leer('movimiento', self.m1['_id'])['subcategoria'], 'medicamentos')

    def test_rechazos(self):
        for args in (('roperia', 'medicamentos'), ('salud', 'corporal'), ('salud', 'medicamentos', '--excepto', 'Nadie')):
            with self.subTest(args), self.assertRaises(CommandError):
                correr('poner_subcategoria', *args)


class CambiarAreaTests(PruebaAPI):
    def setUp(self):
        super().setUp()
        self.eli = self.crear_usuario('secretaria', 'Usuario', nombre='Elizabeth', area='Almacén')

    def test_sin_si_no_cambia_nada(self):
        self.assertIn('Almacén -> Secretaría', correr('cambiar_area', 'elizabeth', 'secretaria'))
        self.assertEqual(self.couch.leer('usuario', self.eli['_id'])['area'], 'Almacén')

    def test_cambia_sin_dejar_actividad(self):
        correr('cambiar_area', 'Elizabeth', 'secretaria', '--si')
        doc = self.couch.leer('usuario', self.eli['_id'])
        self.assertEqual(doc['area'], 'Secretaría')
        self.assertNotIn('cambios', doc)
        self.assertNotIn('cambios', self.couch.leer('usuario', self.admin['_id']))
        self.assertEqual(doc['clave'], self.eli['clave'])
        self.assertIn('ya es de Secretaría', correr('cambiar_area', 'secretaria', 'Secretaría', '--si'))

    def test_rechazos(self):
        for args in (('Nadie', 'cocina'), ('Elizabeth', '1')):
            with self.subTest(args), self.assertRaises(CommandError):
                correr('cambiar_area', *args)


class CargarNinosTests(PruebaAPI):
    TXT = ('\ufeffGRUPO UNO:\nMateo Quispe Mamani\n  Juan Pablo   Rojas Flores \n\ngrupo dos:\n'
           'Luis del Carmen Soto Vera\nAna / de la Cruz Rojas\n')

    def archivo(self, texto):
        with tempfile.NamedTemporaryFile('w', suffix='.txt', delete=False, encoding='utf-8') as f:
            f.write(texto)
        self.addCleanup(os.remove, f.name)
        return f.name

    def test_sin_si_no_carga_nada(self):
        texto = correr('cargar_ninos', self.archivo(self.TXT))
        self.assertIn('se agrega Grupo Uno: Juan Pablo | Rojas Flores', texto)
        self.assertIn('Grupo Uno: 2, Grupo Dos: 2 · 4 por agregar', texto)
        self.assertEqual(self.couch.todos('residente'), [])

    def test_carga_y_no_repite(self):
        self.couch.poner('residente', {'_id': 'residente:grupo-uno:mateo-quispe-mamani', 'nombre': 'Mateo',
                                       'apellidos': 'Quispe Mamani', 'casa': 'Grupo Uno', 'polo': 'S'})
        correr('cargar_ninos', self.archivo(self.TXT), '--si')
        docs = {d['_id']: d for d in self.couch.todos('residente')}
        self.assertEqual(len(docs), 4)
        self.assertEqual(docs['residente:grupo-uno:mateo-quispe-mamani']['polo'], 'S')
        ana = docs['residente:grupo-dos:ana-de-la-cruz-rojas']
        self.assertEqual((ana['nombre'], ana['apellidos'], ana['casa'], ana['tipo']), ('Ana', 'de la Cruz Rojas', 'Grupo Dos', 'residente'))
        self.assertIn('0 por agregar', correr('cargar_ninos', self.archivo(self.TXT), '--si'))

    def test_errores_del_archivo(self):
        for texto in ('Mateo Quispe Mamani\n', 'A:\nMateo Quispe\n', 'A:\nMateo Quispe Mamani\nMateo Quispe Mamani\n', ''):
            with self.subTest(texto), self.assertRaises(CommandError):
                correr('cargar_ninos', self.archivo(texto))
