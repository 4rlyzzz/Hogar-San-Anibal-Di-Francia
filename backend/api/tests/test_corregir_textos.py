from io import StringIO

from django.core.management import call_command

from .base import PruebaAPI


def correr(*args):
    salida = StringIO()
    call_command('corregir_textos', *args, stdout=salida, stderr=StringIO())
    return salida.getvalue()


class CorregirTextosTests(PruebaAPI):
    def setUp(self):
        super().setUp()
        self.gasas = self.crear_producto('GASAS 10X10 Cm', 'salud', 'cajas', cantidad=4)
        self.mov = self.couch.poner('movimiento', {
            'producto_id': self.gasas['_id'], 'insumo': 'GASAS 10X10 Cm', 'categoria': 'Salud', 'movimiento': 'Ingreso', 'cantidad': 4,
            'saldo': 4, 'actividad': 'RECOJO DE MEDICAMENTOS', 'observaciones': '', 'para': ['MANUEL QUISPE']})

    def nombre(self, p):
        return self.couch.leer('producto', p['_id'])['nombre']

    def test_sin_si_solo_muestra(self):
        texto = correr()
        self.assertIn('"GASAS 10X10 Cm" -> "Gasas 10 x 10 cm"', texto)
        self.assertIn('"RECOJO DE MEDICAMENTOS" -> "Recojo de medicamentos"', texto)
        self.assertEqual(self.nombre(self.gasas), 'GASAS 10X10 Cm')
        self.assertEqual(self.couch.leer('movimiento', self.mov['_id'])['actividad'], 'RECOJO DE MEDICAMENTOS')

    def test_guarda_sin_tocar_el_stock(self):
        correr('--si')
        p = self.couch.leer('producto', self.gasas['_id'])
        self.assertEqual((p['nombre'], p['cantidad'], p['unidos']), ('Gasas 10 x 10 cm', 4, ['GASAS 10X10 Cm']))
        m = self.couch.leer('movimiento', self.mov['_id'])
        self.assertEqual((m['actividad'], m['para'], m['cantidad'], m['saldo']), ('Recojo de medicamentos', ['Manuel Quispe'], 4, 4))
        self.assertIn('No hay nada que corregir', correr())

    def test_si_quedaria_como_otro_no_se_cambia(self):
        junto = self.crear_producto('Risperidona 2MG', 'salud', 'tabletas')
        self.crear_producto('Risperidona 2 mg', 'salud', 'tabletas')
        self.assertIn('NO SE CAMBIAN', correr('--si'))
        self.assertEqual(self.nombre(junto), 'Risperidona 2MG')

    def test_quita_tabl_solo_si_se_cuenta_en_tabletas(self):
        tabletas = self.crear_producto('Cefalexina 500 mg tabl.', 'salud', 'tabletas')
        self.crear_producto('Nitrofurantoina 100 mg', 'salud', 'tabletas')
        capsulas = self.crear_producto('Nitrofurantoina 100 mg caps.', 'salud', 'cápsulas')
        correr('--si')
        self.assertEqual(self.nombre(tabletas), 'Cefalexina 500 mg')
        # ya hay otra con ese nombre: se queda con su "Caps"
        self.assertEqual(self.nombre(capsulas), 'Nitrofurantoina 100 mg Caps')

    def test_excepto_y_el_tamano_que_agrega_la_app(self):
        arroz = self.crear_producto('ARROZ EXTRA bolsa 1 kg', 'alimentos', 'bolsas', envase='Bolsa', contenido=1, medida='kg')
        correr('--si', '--excepto', 'gasas 10x10 cm')
        self.assertEqual(self.nombre(self.gasas), 'GASAS 10X10 Cm')
        self.assertEqual(self.nombre(arroz), 'Arroz Extra bolsa 1 kg')
