"""Inventarios separados (Higiene, Limpieza, Ropería) y la pestaña Tallas de Ropería."""
from unittest import mock

from api import categorias, movimientos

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

    def test_tipo_de_pantalon_y_calzado(self):
        r = self.agregar(pantalonTipo='Overol', calzadoTipo='  botines de caña alta ')
        self.assertEqual(r.status_code, 201, r.data)
        doc = self.couch.leer('residente', r.data['id'])
        self.assertEqual((doc['pantalonTipo'], doc['calzadoTipo']), ('overol', 'botines de caña alta'))
        otro = self.couch.leer('residente', self.agregar(nombre='Hugo').data['id'])
        self.assertEqual((otro['pantalonTipo'], otro['calzadoTipo']), ('', ''))


class SubcategoriasTests(PruebaAPI):
    def setUp(self):
        super().setUp()
        self.entrar_como(self.admin)

    def crear(self, **datos):
        return self.client.post('/api/inventario/', {'nombre': 'Arroz', 'categoria': 'Alimentos', 'unidad': 'kg', 'stock_minimo': 2, **datos}, format='json')

    def test_se_guarda_la_subcategoria(self):
        for categoria, sub in (('Alimentos', 'secos'), ('Higiene', 'piel'), ('Salud', 'farmacia')):
            r = self.crear(nombre=f'Algo de {categoria}', categoria=categoria, subcategoria=sub)
            self.assertEqual(r.status_code, 201, r.data)
            self.assertEqual(self.couch.leer('producto', r.data['id'])['subcategoria'], sub)

    def test_solo_las_de_su_inventario(self):
        self.assertEqual(self.crear(subcategoria='piel').status_code, 400)
        self.assertEqual(self.crear(categoria='Limpieza', subcategoria='secos').status_code, 400)
        r = self.crear(nombre='Lentejas')
        self.assertEqual(r.status_code, 201)
        self.assertIsNone(self.couch.leer('producto', r.data['id'])['subcategoria'])

    def test_se_le_pone_despues(self):
        doc_id = self.crear().data['id']
        r = self.client.put(f'/api/inventario/{doc_id}/', {'subcategoria': 'secos'}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(self.couch.leer('producto', doc_id)['subcategoria'], 'secos')
        self.assertEqual(self.client.put(f'/api/inventario/{doc_id}/', {'subcategoria': 'farmacia'}, format='json').status_code, 400)
        self.assertEqual(self.couch.leer('producto', doc_id)['subcategoria'], 'secos')

    def test_el_movimiento_lleva_la_subcategoria(self):
        doc_id = self.crear(subcategoria='secos').data['id']
        m = self.client.post('/api/movimientos/', {'tipo': 'ingreso', 'producto_id': doc_id, 'cantidad': 3}, format='json')
        self.assertEqual(m.status_code, 201, m.data)
        self.assertEqual(m.data['movimiento']['subcategoria'], 'secos')


class RoperiaUnirYParaTests(PruebaAPI):
    def setUp(self):
        super().setUp()
        self.entrar_como(self.admin)

    def prenda(self, **datos):
        r = self.client.post('/api/inventario/', {'categoria': 'Ropería', 'stock_minimo': 0, **datos}, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        return r.data['id']

    def test_unir_solo_misma_prenda_y_talla(self):
        m = self.prenda(prenda='polo', talla='M')
        l = self.prenda(prenda='polo', talla='L')
        r = self.client.post('/api/productos/unir/', {'origen_id': m, 'destino_id': l}, format='json')
        self.assertEqual(r.status_code, 400, r.data)
        self.assertIn('prenda y talla', r.data['error'])
        otro_m = self.prenda(prenda='polo', talla='M', detalle='manga larga')
        self.assertEqual(self.client.post('/api/productos/unir/', {'origen_id': otro_m, 'destino_id': m}, format='json').status_code, 200)

    def test_para_quien_con_su_grupo(self):
        doc_id = self.prenda(prenda='polo', talla='M')
        self.client.post('/api/movimientos/', {'tipo': 'ingreso', 'producto_id': doc_id, 'cantidad': 3}, format='json')
        nombre = 'Gabriel del Corazón de Jesús Ccorimanya Puma (Franciscos)'
        r = self.client.post('/api/movimientos/', {'tipo': 'salida', 'producto_id': doc_id, 'cantidad': 1, 'para': [nombre]}, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data['movimiento']['para'], [nombre])


class RoperiaDestinoTests(PruebaAPI):
    def setUp(self):
        super().setUp()
        self.entrar_como(self.admin)
        r = self.client.post('/api/inventario/', {'categoria': 'Ropería', 'stock_minimo': 0, 'prenda': 'polo', 'talla': 'L'}, format='json')
        self.polo = r.data['id']
        self.mover('ingreso', cantidad=12)

    def mover(self, tipo, **datos):
        return self.client.post('/api/movimientos/', {'tipo': tipo, 'producto_id': self.polo, **datos}, format='json')

    def stock(self):
        return self.couch.leer('producto', self.polo)['cantidad']

    def test_salida_a_otro_lugar(self):
        r = self.mover('salida', cantidad=8, destino='lugar', lugar='Cáritas', para=['Mateo'])
        self.assertEqual(r.status_code, 201, r.data)
        mov = r.data['movimiento']
        self.assertEqual((mov['destino'], mov['lugar'], mov['para']), ('lugar', 'Cáritas', []))
        self.assertEqual(self.stock(), 4)

    def test_salida_a_un_grupo(self):
        mov = self.mover('salida', cantidad=5, destino='grupo', lugar='Josefinos').data['movimiento']
        self.assertEqual((mov['destino'], mov['lugar']), ('grupo', 'Josefinos'))

    def test_salida_a_ninos_y_al_hogar(self):
        mov = self.mover('salida', cantidad=2, destino='ninos', para=['Mateo (Franciscos)', 'Bruno (Franciscos)']).data['movimiento']
        self.assertEqual((mov['destino'], mov['lugar'], mov['para']), ('ninos', '', ['Mateo (Franciscos)', 'Bruno (Franciscos)']))
        mov = self.mover('salida', cantidad=1, destino='hogar', lugar='Cáritas').data['movimiento']
        self.assertEqual((mov['destino'], mov['lugar'], mov['para']), ('hogar', '', []))

    def test_sin_destino_se_deduce_de_para(self):
        self.assertEqual(self.mover('salida', cantidad=1).data['movimiento']['destino'], 'hogar')
        self.assertEqual(self.mover('salida', cantidad=1, para=['Mateo']).data['movimiento']['destino'], 'ninos')

    def test_destino_incompleto_no_cambia_el_stock(self):
        for datos, texto in (({'destino': 'grupo'}, 'grupo'), ({'destino': 'lugar', 'lugar': '  '}, 'lugar'),
                             ({'destino': 'ninos'}, 'para quién'), ({'destino': 'cielo'}, 'a dónde')):
            r = self.mover('salida', cantidad=1, **datos)
            self.assertEqual(r.status_code, 400, datos)
            self.assertIn(texto, r.data['error'])
        self.assertEqual(self.stock(), 12)

    def test_otras_categorias_no_guardan_destino(self):
        self.crear_producto('Paracetamol', categoria='salud', unidad='cajas', cantidad=5, lotes=[self.lote(1, 5)])
        r = self.client.post('/api/movimientos/', {'tipo': 'salida', 'producto_id': 'producto:salud:paracetamol', 'cantidad': 1,
                                                   'destino': 'lugar', 'lugar': 'Cáritas', 'para': ['Mateo']}, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertNotIn('destino', r.data['movimiento'])
        self.assertEqual(r.data['movimiento']['para'], ['Mateo'])

    def test_ingreso_para_un_nino_va_directo_a_su_ropero(self):
        r = self.mover('ingreso', cantidad=3, donador='Familia Torres Medina', actividad='Padrino', para=['Mateo (Franciscos)', 'Bruno'])
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(self.stock(), 12)
        ingreso, salida = r.data['movimientos']
        self.assertEqual(r.data['movimiento'], ingreso)
        self.assertEqual((ingreso['movimiento'], ingreso['cantidad'], ingreso['saldo'], ingreso['para']), ('Ingreso', 3, 15, ['Mateo (Franciscos)']))
        self.assertEqual(ingreso['donador'], 'Familia Torres Medina')
        self.assertEqual((salida['movimiento'], salida['cantidad'], salida['saldo']), ('Salida', 3, 12))
        self.assertEqual((salida['destino'], salida['para']), ('ropero', ['Mateo (Franciscos)']))
        self.assertEqual(len(self.couch.todos('movimiento')), 3)
        self.assertLess(ingreso['creado'], salida['creado'])
        lote = next(l for l in self.couch.leer('producto', self.polo)['lotes'] if l['id'] == ingreso['loteId'])
        self.assertEqual(lote['quedan'], 0)
        self.assertEqual(salida['lotes'][0]['id'], lote['id'])

    def test_ingreso_para_un_nino_se_deshace_si_falla_la_salida(self):
        original, llamadas = movimientos.create_document, []

        def segunda_falla(doc):
            llamadas.append(doc)
            if len(llamadas) == 2:
                return {'error': 'falla simulada'}, 500
            return original(doc)

        antes = self.couch.leer('producto', self.polo)
        with mock.patch.object(movimientos, 'create_document', segunda_falla):
            r = self.mover('ingreso', cantidad=3, para=['Mateo'])
        self.assertEqual(r.status_code, 502)
        despues = self.couch.leer('producto', self.polo)
        self.assertEqual((despues['cantidad'], despues['lotes']), (antes['cantidad'], antes['lotes']))
        self.assertEqual(len(self.couch.todos('movimiento')), 1)

    def test_otras_categorias_ignoran_para_en_ingreso(self):
        self.crear_producto('Arroz', unidad='kg')
        r = self.client.post('/api/movimientos/', {'tipo': 'ingreso', 'producto_id': 'producto:alimentos:arroz', 'cantidad': 2, 'para': ['Mateo']}, format='json')
        self.assertEqual(r.status_code, 201)
        self.assertEqual(r.data['movimientos'], [r.data['movimiento']])
        self.assertEqual(r.data['movimiento']['para'], [])
