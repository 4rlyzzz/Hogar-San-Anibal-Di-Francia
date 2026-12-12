"""Inventarios separados (Higiene, Limpieza, Ropería) y la pestaña Tallas de Ropería."""
from api import categorias

from .base import PruebaAPI


class InventariosNuevosTests(PruebaAPI):
    def setUp(self):
        super().setUp()
        self.entrar_como(self.admin)

    def crear(self, **datos):
        return self.client.post('/api/inventario/', {'nombre': 'Jabón líquido', 'unidad': 'botellas', 'stock_minimo': 2, **datos}, format='json')

    def test_cada_inventario_se_guarda_aparte(self):
        for pantalla, guardado in (('Higiene', 'higiene'), ('Limpieza', 'limpieza'), ('Salud', 'salud'), ('Alimentos', 'alimentos')):
            r = self.crear(nombre=f'Producto de {pantalla}', categoria=pantalla)
            self.assertEqual(r.status_code, 201, r.data)
            self.assertEqual(self.couch.leer('producto', r.data['id'])['categoria'], guardado)

    def test_higiene_ya_no_es_salud(self):
        self.assertEqual(categorias.grupo('higiene'), 'higiene')
        self.assertEqual(categorias.grupo('medicinas'), 'salud')
        self.assertEqual(categorias.grupo('Ropería'), 'roperia')
        # lo desconocido sigue yendo a Alimentos (como antes)
        self.assertEqual(categorias.grupo('otra cosa'), 'alimentos')

    def test_mismo_nombre_en_salud_y_en_higiene(self):
        self.assertEqual(self.crear(nombre='Pañales', categoria='Salud').status_code, 201)
        self.assertEqual(self.crear(nombre='Pañales', categoria='Higiene').status_code, 201)
        self.assertEqual(self.crear(nombre='Pañales', categoria='Higiene').status_code, 409)

    def test_el_historial_dice_el_inventario(self):
        r = self.crear(nombre='Lejía', categoria='Limpieza', unidad='botellas')
        m = self.client.post('/api/movimientos/', {'tipo': 'ingreso', 'producto_id': r.data['id'], 'cantidad': 3}, format='json')
        self.assertEqual(m.status_code, 201, m.data)
        self.assertEqual({x['categoria'] for x in self.couch.todos('movimiento')}, {'Limpieza'})

    def test_prenda_con_su_talla(self):
        r = self.crear(nombre='lo que sea', categoria='Ropería', prenda='polo', talla='m')
        self.assertEqual(r.status_code, 201, r.data)
        doc = self.couch.leer('producto', r.data['id'])
        # el nombre sale de la prenda y la talla (asi Tallas la encuentra)
        self.assertEqual((doc['categoria'], doc['nombre'], doc['prenda'], doc['talla'], doc['unidad']), ('roperia', 'Polo talla M', 'polo', 'M', 'unidades'))

        calzado = self.crear(categoria='Ropería', prenda='calzado', talla='40')
        self.assertEqual(self.couch.leer('producto', calzado.data['id'])['unidad'], 'pares')
        buzo = self.crear(categoria='Ropería', prenda='pantalon', talla='28', detalle='buzo')
        self.assertEqual(self.couch.leer('producto', buzo.data['id'])['nombre'], 'Pantalón talla 28 buzo')
        casaca = self.crear(categoria='Ropería', prenda='otro', talla='M', detalle='Casaca')
        self.assertEqual(self.couch.leer('producto', casaca.data['id'])['nombre'], 'Casaca talla M')

    def test_prenda_sin_datos(self):
        self.assertEqual(self.crear(categoria='Ropería', talla='M').status_code, 400)
        self.assertEqual(self.crear(categoria='Ropería', prenda='polo').status_code, 400)
        self.assertEqual(self.crear(categoria='Ropería', prenda='otro', talla='M').status_code, 400)
        # la misma prenda y talla dos veces: es la misma
        self.assertEqual(self.crear(categoria='Ropería', prenda='polo', talla='S').status_code, 201)
        self.assertEqual(self.crear(categoria='Ropería', prenda='polo', talla='s').status_code, 409)


class TallasTests(PruebaAPI):
    def setUp(self):
        super().setUp()
        self.entrar_como(self.usuario)

    def agregar(self, **datos):
        return self.client.post('/api/residentes/', {'nombre': 'Juan Pablo', 'casa': 'Angelitos', 'polo': 'l', 'pantalon': '32', 'calzado': '', **datos}, format='json')

    def test_agrega_y_lista(self):
        r = self.agregar(nota='prefiere overol')
        self.assertEqual(r.status_code, 201, r.data)
        lista = self.client.get('/api/residentes/').data
        self.assertEqual(len(lista), 1)
        self.assertEqual((lista[0]['nombre'], lista[0]['casa'], lista[0]['polo'], lista[0]['calzado'], lista[0]['nota']),
                         ('Juan Pablo', 'Angelitos', 'L', '', 'prefiere overol'))

    def test_nombre_y_casa_obligatorios(self):
        self.assertEqual(self.agregar(nombre='').status_code, 400)
        self.assertEqual(self.agregar(casa=' ').status_code, 400)

    def test_mismo_nombre_solo_en_otra_casa(self):
        self.assertEqual(self.agregar(nombre='Gabriel', casa='Franciscos').status_code, 201)
        self.assertEqual(self.agregar(nombre='gabriel', casa='franciscos').status_code, 409)
        self.assertEqual(self.agregar(nombre='Gabriel', casa='Josefinos').status_code, 201)

    def test_cambia_sus_tallas(self):
        doc_id = self.agregar().data['id']
        r = self.client.put(f'/api/residentes/{doc_id}/', {'nombre': 'Juan Pablo', 'casa': 'Angelitos', 'polo': 'XL', 'pantalon': '34', 'calzado': '41'}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        doc = self.couch.leer('residente', doc_id)
        self.assertEqual((doc['polo'], doc['pantalon'], doc['calzado'], doc['tipo']), ('XL', '34', '41', 'residente'))

    def test_solo_un_administrador_lo_quita(self):
        doc_id = self.agregar().data['id']
        rev = self.couch.leer('residente', doc_id)['_rev']
        self.assertEqual(self.client.delete(f'/api/residentes/{doc_id}/?_rev={rev}').status_code, 403)
        self.entrar_como(self.admin)
        self.assertEqual(self.client.delete(f'/api/residentes/{doc_id}/?_rev={rev}').status_code, 200)
        self.assertIsNone(self.couch.leer('residente', doc_id))

    def test_hay_que_iniciar_sesion(self):
        self.salir()
        self.assertEqual(self.client.get('/api/residentes/').status_code, 401)
