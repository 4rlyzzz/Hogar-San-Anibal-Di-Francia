import { useState } from 'react';
import { estado } from '../estado.js';
import { cambiar, cerrarModal, mostrarToast } from '../acciones.js';
import { necesidades, pedidoPorPrenda, textoPedido, nombrePrenda, casasSugeridas } from '../logica/roperia.js';
import { Fondo, Cabecera } from './Formulario.jsx';

const codigos = { polo: 'PO', pantalon: 'PA', calzado: 'CA' };
const cantidadPedido = (prenda, n) => (prenda === 'calzado' ? `${n} ${n === 1 ? 'par' : 'pares'}` : n);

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

export function totalPedido(pedido) {
  return pedido.reduce((t, g) => t + g.total, 0);
}

export function BotonCopiar({ lineas, clase = 'btn-blanco' }) {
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

export function PedidoEtiquetas({ pedido }) {
  return pedido.map(g => (
    <div key={g.prenda} className="pedido-grupo">
      <span className="pedido-grupo-titulo">{g.titulo.toUpperCase()} · {cantidadPedido(g.prenda, g.total)}</span>
      <div className="pedido-etiquetas">
        {g.items.map(i => (
          <span key={i.talla} className="pedido-etiqueta">
            Talla {i.talla} × {i.n}{i.detalle && <small> ({i.detalle})</small>}
          </span>
        ))}
      </div>
    </div>
  ));
}

export function ModalPedidoRoperia() {
  const grupos = necesidades(estado.residentes, estado.roperia);
  const pedido = pedidoPorPrenda(grupos);
  const total = totalPedido(pedido);
  return (
    <Fondo>
      <div className="modal modal-pedido-roperia">
        <Cabecera codigo="!" color="rojo" titulo="Para pedir en donaciones"
          subtitulo={total ? `Faltan ${total} ${total === 1 ? 'prenda' : 'prendas'} · ${estado.residentes.length} residentes · 1 prenda por persona` : 'No falta nada'} />
        <div className="modal-cuerpo">
          {pedido.map(g => (
            <section key={g.prenda} className="pedido-seccion">
              <h3 className="detalle-titulo">{g.titulo.toUpperCase()}</h3>
              {g.items.map(i => (
                <div key={i.talla} className="pedido-fila">
                  <span>Talla {i.talla}{i.detalle && <small> ({i.detalle})</small>}</span>
                  <b>{cantidadPedido(g.prenda, i.n)}</b>
                </div>
              ))}
            </section>
          ))}
          {!total && <p className="talla-vacia-texto">Hay al menos una prenda de cada talla para cada residente.</p>}
        </div>
        {total > 0 && <div className="modal-footer"><BotonCopiar lineas={textoPedido(grupos)} clase="btn-verde" /></div>}
      </div>
    </Fondo>
  );
}

export function ModalTallaRoperia({ modal }) {
  const grupo = necesidades(estado.residentes, estado.roperia).find(g => g.prenda === modal.prenda);
  const f = grupo?.filas.find(x => x.talla === modal.talla);
  if (!f) return null;
  const estadoTexto = f.estado === 'falta' ? `${f.faltan === 1 ? 'falta' : 'faltan'} ${f.faltan}` : f.estado === 'sobra' ? `${f.sobran === 1 ? 'sobra' : 'sobran'} ${f.sobran}` : 'justo';
  const verTallas = () => {
    cerrarModal();
    cambiar(e => (e.roperiaVista.pestana = 'tallas'));
  };
  return (
    <Fondo>
      <div className="modal modal-talla-roperia">
        <Cabecera codigo={codigos[modal.prenda]} color="rosa" titulo={nombrePrenda({ prenda: modal.prenda, talla: modal.talla })}
          subtitulo={`La usan ${f.usan} · hay ${f.hay} · ${estadoTexto}`} />
        <div className="modal-cuerpo">
          <section>
            <h3 className="detalle-titulo">QUIÉNES LA USAN</h3>
            {porGrupo(f.quienes).map(([casa, lista]) => (
              <div key={casa} className="talla-grupo">
                <span className="talla-grupo-nombre">{casa}</span>
                {lista.map(q => (
                  <div key={q.id ?? q.nombre} className="talla-persona">
                    <div>
                      <b>{q.nombre}</b>
                      {q.otroTipo
                        ? <small className="talla-persona-otro">Se prefiere {q.tipo}</small>
                        : <small>{q.tipo ? `Prefiere ${q.tipo}` : 'Le sirve cualquiera'}</small>}
                      {q.nota && <small className="talla-persona-nota">Nota: {q.nota}</small>}
                    </div>
                    <span className={`pastilla ${q.cubierto ? 'verde' : 'rojo'}`}>{q.cubierto ? 'Cubierto' : 'Falta'}</span>
                  </div>
                ))}
              </div>
            ))}
            {!f.quienes.length && <p className="talla-vacia-texto">Nadie la usa</p>}
          </section>
          <section>
            <h3 className="detalle-titulo">EN ROPERÍA DE ESTA TALLA</h3>
            {f.stock.filter(s => s.cantidad > 0).map(s => (
              <div key={s.id ?? s.nombre} className="talla-stock">
                <span>{s.nombre}</span>
                <b>{s.cantidad}{s.para.length > 0 && <span className="talla-stock-para"> → {s.para.join(', ')}</span>}</b>
              </div>
            ))}
            {!f.hay && <p className="talla-vacia-texto">No hay ninguna</p>}
          </section>
          {f.usan > 0 && <button type="button" className="btn btn-blanco" data-accion="ver-tallas" onClick={verTallas}>Ver sus tallas</button>}
        </div>
      </div>
    </Fondo>
  );
}
