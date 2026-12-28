import json
from pathlib import Path
from unittest import TestCase

from api import formato

CASOS = Path(__file__).resolve().parents[3] / 'frontend' / 'pruebas' / 'formatos.json'


class FormatoTests(TestCase):
    def test_los_mismos_casos_que_la_pantalla(self):
        casos = json.loads(CASOS.read_text(encoding='utf-8'))
        for que, funcion in (('nombre', formato.nombre), ('texto', formato.texto), ('persona', formato.persona)):
            for escrito, queda in casos[que]:
                with self.subTest(que=que, escrito=escrito):
                    self.assertEqual(funcion(escrito), queda)
                    self.assertEqual(funcion(queda), queda)
