import { useState } from 'react';
import { estado } from '../estado.js';
import { cambiar, cerrarModal, mostrarToast, guardarMinimosRoperia } from '../acciones.js';
import { necesidades, pedidoRoperia, textoCuantosOtros, nombrePrenda, casasSugeridas, prendasConTalla, textoMinimos, textoAlcanza } from '../logica/roperia.js';
import { useFormulario, Fondo, Cabecera, CampoNumero, MensajeError, Botones } from './Formulario.jsx';

const codigos = { polo: 'PO', pantalon: 'PA', calzado: 'CA' };
const cantidadPedido = (prenda, n, unidad = prenda === 'calzado' ? 'pares' : '') => textoCuantosOtros({ n, unidad });
const queEs = (g, i) => (g.prenda === 'otro' ? i.talla : `Talla ${i.talla}`);

function porGrupo(quienes) {
  const grupos = new Map();
  for (const q of quienes) {
    const casa = q.casa || 'Sin grupo';
    if (!grupos.has(casa)) grupos.set(casa, []);
    grupos.get(casa).push(q);
  }
  const orden = casa => (casasSugeridas.includes(casa) ? casasSugeridas.indexOf(casa) : casa === 'Sin grupo' ? 99 : 50);
  return [...grupos].sort(([a], [b]) => orden(a) - orden(b) || a.localeCompare(b));
}

function BotonCopiar({ lineas, clase = 'btn-blanco' }) {
  const [copiado, setCopiado] = useState(false);
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(`Necesitamos:\n${lineas.map(p => `- ${p}`).join('\n')}`);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      mostrarToast('No se pudo copiar: selecciona el texto y cópialo a mano');
    }
  };
  return <button type="button" className={`btn ${clase}`} data-accion="copiar-pedido" onClick={copiar}>{copiado ? '✓ Copiado' : 'Copiar la lista'}</button>;
}

export function ModalPedidoRoperia() {
  const { pedido, total, lineas } = pedidoRoperia(estado);
  return (
    <Fondo>
      <div className="modal modal-pedido-roperia">
        <Cabecera codigo="!" color="rojo" titulo="Para pedir en donaciones"
          subtitulo={total ? `${total === 1 ? 'Falta' : 'Faltan'} ${total} ${total === 1 ? 'prenda' : 'prendas'} · mínimo por niño: ${textoMinimos(estado.minimosRoperia)}` : 'No falta nada'} />
        <div className="modal-cuerpo">
          {pedido.map(g => (
            <section key={g.prenda} className="pedido-seccion">
              <h3 className="detalle-titulo">{g.titulo.toUpperCase()}</h3>
              {g.items.map(i => (
                <div key={i.talla} className="pedido-fila">
                  <span>{queEs(g, i)}{i.detalle && <small> ({i.detalle})</small>}</span>
                  <b>{cantidadPedido(g.prenda, i.n, i.unidad)}</b>
                </div>
              ))}
            </section>
          ))}
          {!total && <p className="talla-vacia-texto">Todos tienen su mínimo, o hay ropa guardada para completarlo.</p>}
        </div>
        {total > 0 && <div className="modal-footer"><BotonCopiar lineas={lineas} clase="btn-verde" /></div>}
      </div>
    </Fondo>
  );
}

export function ModalTallaRoperia({ modal }) {
  const grupo = necesidades(estado.residentes, estado.roperia, estado.minimosRoperia).find(g => g.prenda === modal.prenda);
  const f = grupo?.filas.find(x => x.talla === modal.talla);
  if (!f) return null;
  const verTallas = () => {
    cerrarModal();
    cambiar(e => (e.roperiaVista.pestana = 'tallas'));
  };
  return (
    <Fondo>
      <div className="modal modal-talla-roperia">
        <Cabecera codigo={codigos[modal.prenda]} color="rosa" titulo={nombrePrenda({ prenda: modal.prenda, talla: modal.talla })}
          subtitulo={f.usan === 1 ? 'La usa 1 niño' : `La usan ${f.usan} niños`} />
        <div className="modal-cuerpo">
          <p className={`talla-alcanza ${f.faltan ? 'rojo' : 'verde'}`}>{textoAlcanza(f)}</p>
          <section>
            <h3 className="detalle-titulo">QUIÉNES LA USAN</h3>
            {porGrupo(f.quienes).map(([casa, lista]) => (
              <div key={casa} className="talla-grupo">
                <span className="talla-grupo-nombre">{casa}</span>
                {lista.map(q => (
                  <div key={q.id ?? q.nombre} className="talla-persona">
                    <div>
                      <b>{q.nombre}</b>
                      {q.minimo > 1 && <small>Tiene {q.tiene} de {q.minimo}</small>}
                      {q.tipo && <small>Prefiere {q.tipo}</small>}
                      {q.nota && <small className="talla-persona-nota">Nota: {q.nota}</small>}
                    </div>
                    <span className={`pastilla ${q.necesita ? 'gris' : 'verde'}`}>{!q.necesita ? 'Ya tiene' : q.minimo > 1 ? `Necesita ${q.necesita}` : 'Necesita'}</span>
                  </div>
                ))}
              </div>
            ))}
            {!f.quienes.length && <p className="talla-vacia-texto">Nadie la usa</p>}
          </section>
          {f.usan > 0 && <button type="button" className="btn btn-blanco" data-accion="ver-tallas" onClick={verTallas}>Ver sus tallas</button>}
        </div>
      </div>
    </Fondo>
  );
}

// cuantas prendas debe tener cada niño
export function ModalMinimosRoperia() {
  const f = useFormulario();
  return (
    <Fondo>
      <form className="modal" id="form-minimos-roperia" ref={f.formulario} noValidate onSubmit={e => f.enviar(e, guardarMinimosRoperia)}>
        <Cabecera codigo="3" color="rosa" titulo="Mínimo por niño" subtitulo="Cuánta ropa debe tener cada uno" />
        <div className="modal-cuerpo">
          <div className="tres-columnas">
            {prendasConTalla.map(([p, titulo]) => (
              <div key={p} className="campo">
                <label htmlFor={`minimo-${p}`}>{titulo.toUpperCase()}</label>
                <CampoNumero id={`minimo-${p}`} decimales={0} defaultValue={estado.minimosRoperia[p]} onAviso={f.setError} />
              </div>
            ))}
          </div>
          <small>Vale para todos los niños. Si uno tiene menos, la diferencia sale en <b>¿Qué falta?</b> Con 0, esa prenda no se pide.</small>
          <MensajeError f={f} />
        </div>
        <Botones textoGuardar="Guardar" enviando={f.enviando} />
      </form>
    </Fondo>
  );
}
