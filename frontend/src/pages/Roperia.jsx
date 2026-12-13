// Ropería: ¿Qué falta? (lo que hay que pedir en donaciones), Prendas (el inventario por talla)
// y Tallas (la talla de cada residente, con la que se calcula lo que falta)
import { useEstado } from '../estado.js';
import { cambiar, abrirResidente, abrirModal } from '../acciones.js';
import { necesidades, textoPedido, casasSugeridas, nombreFila, notaFalta, pedidoPorPrenda, resumenPedido, faltanPorResidente } from '../logica/roperia.js';
import { Encabezado, TituloSeccion } from '../components/Comunes.jsx';
import { BotonCopiar, PedidoEtiquetas, totalPedido } from '../components/Roperia.jsx';
import { Inventario } from './Inventario.jsx';

const pestanas = [['falta', '¿Qué falta?'], ['prendas', 'Prendas'], ['tallas', 'Tallas']];

function Pestanas({ actual }) {
  return (
    <div className="filtros pestanas-roperia" role="tablist" aria-label="Ropería">
      {pestanas.map(([valor, texto]) => (
        <button key={valor} type="button" role="tab" aria-selected={valor === actual} className={valor === actual ? 'activo' : ''}
          data-accion="pestana-roperia" onClick={() => cambiar(e => (e.roperiaVista.pestana = valor))}>
          {texto}
        </button>
      ))}
    </div>
  );
}

// ---------- ¿Qué falta? ----------
const textoEstado = f => {
  if (f.estado === 'justo') return 'Justo';
  const n = Math.abs(f.diferencia);
  return `${f.estado === 'falta' ? 'Falta' : 'Sobra'}${n === 1 ? '' : 'n'} ${n}`;
};

function Quienes({ quienes, maximo = 3 }) {
  const lista = quienes.length <= maximo ? quienes : quienes.slice(0, maximo - 1);
  const mas = quienes.length - lista.length;
  return (
    <small className="falta-quienes">
      Para {lista.map((q, i) => (
        <span key={q.id ?? q.nombre}>{i ? ', ' : ''}{q.nombre}{q.tipo && <b className="falta-tipo"> · {q.tipo}</b>}</span>
      ))}{mas > 0 && ` y ${mas} más`}
    </small>
  );
}
const colorEstado = { falta: 'rojo', justo: 'verde', sobra: 'azul' };

function QueFalta({ estado }) {
  const grupos = necesidades(estado.residentes, estado.roperia);
  const pedido = pedidoPorPrenda(grupos);
  const lineas = textoPedido(grupos);
  const total = totalPedido(pedido);

  if (estado.residentes.length === 0) {
    return (
      <div className="panel roperia-vacio">
        <TituloSeccion codigo="?" color="rosa" titulo="¿Qué es esto?" detalle="" />
        <p>
          Aquí verás <b>qué ropa pedir en donaciones</b>. La app compara la talla de cada residente (pestaña <b>Tallas</b>)
          con las prendas que hay (pestaña <b>Prendas</b>).
        </p>
        <p className="roperia-ejemplo-titulo">Por ejemplo, si 4 personas usan polo talla S y solo hay 1:</p>
        <div className="roperia-ejemplo" aria-hidden="true">
          <div className="falta-fila fila-titulos"><span>TALLA</span><span>LA USAN</span><span>HAY</span><span>ESTADO</span></div>
          <div className="falta-fila"><b>S</b><span>4</span><span>1</span><span><span className="pastilla rojo">Faltan 3</span></span></div>
          <div className="falta-fila"><b>M</b><span>6</span><span>6</span><span><span className="pastilla verde">Justo</span></span></div>
          <div className="falta-fila"><b>L</b><span>2</span><span>8</span><span><span className="pastilla azul">Sobran 6</span></span></div>
        </div>
        <p>Y arriba te arma la lista para pedir: <i>"3 polos talla S"</i>. Para empezar, registra las tallas.</p>
        <button type="button" className="btn btn-verde" onClick={() => cambiar(e => (e.roperiaVista.pestana = 'tallas'))}>Ir a Tallas</button>
      </div>
    );
  }

  return (
    <>
      {total > 0 ? (
        <>
          <div className="panel roperia-resumen pedido-compu">
            <span className="titulo-seccion-icono rojo">!</span>
            <b>Faltan {total} {total === 1 ? 'prenda' : 'prendas'}</b>
            <span className="roperia-resumen-detalle">{resumenPedido(pedido)}</span>
            <button type="button" className="btn btn-blanco" data-accion="ver-pedido" onClick={() => abrirModal({ tipo: 'pedido-roperia', volver: null })}>Ver la lista para pedir</button>
          </div>
          <div className="panel roperia-pedido pedido-celular">
            <TituloSeccion codigo="!" color="rojo" titulo="Para pedir en donaciones" detalle={`Faltan ${total} ${total === 1 ? 'prenda' : 'prendas'} · ${estado.residentes.length} residentes`} />
            <PedidoEtiquetas pedido={pedido} />
            <BotonCopiar lineas={lineas} />
          </div>
        </>
      ) : (
        <div className="panel roperia-pedido completo">
          <TituloSeccion codigo="!" color="verde" titulo="No falta nada" detalle={`${estado.residentes.length} residentes · 1 prenda por persona`} />
          <p>Hay al menos una prenda de cada talla para cada residente.</p>
        </div>
      )}

      <div className="roperia-grupos">
        {grupos.map(g => (
          <div key={g.prenda} className="tabla">
            <div className="tabla-header"><TituloSeccion codigo={g.titulo.slice(0, 2).toUpperCase()} color="rosa" titulo={g.titulo} detalle="" /></div>
            <div className="falta-fila fila-titulos"><span>PRENDA</span><span>LA USAN</span><span>HAY</span><span>ESTADO</span></div>
            {g.filas.map(f => {
              const nota = notaFalta(f);
              return (
                <button key={f.talla} type="button" className="falta-fila fila-boton" data-accion="ver-talla"
                  onClick={() => abrirModal({ tipo: 'talla-roperia', prenda: g.prenda, talla: f.talla, volver: null })}>
                  <b>{nombreFila(g.prenda, f)}</b>
                  <span>{f.usan}</span>
                  <span>{f.hay}</span>
                  <span className="falta-estado">
                    <span className={`pastilla ${colorEstado[f.estado]}`}>{textoEstado(f)}</span>
                    {nota && <small>{nota}</small>}
                  </span>
                  {f.usan ? <Quienes quienes={f.quienes} /> : <small className="falta-quienes">Nadie la usa</small>}
                </button>
              );
            })}
            {g.filas.length === 0 && <div className="vacio">Sin tallas registradas</div>}
          </div>
        ))}
      </div>
    </>
  );
}

// ---------- Tallas ----------
// en celular van seguidas ("Polo: S", "Pantalón: 28 overol") y lo que no usa no se muestra
function Talla({ prenda, talla, tipo, falta = false, vacia = '—' }) {
  return (
    <span className={`talla ${talla ? '' : 'talla-vacia'} ${falta ? 'talla-falta' : ''}`}>
      <span className="solo-movil">{prenda}: </span>
      {talla ? <b>{talla}</b> : vacia}{talla && tipo && <span className="talla-tipo"> {tipo}</span>}
      {falta && <span className="pastilla rojo pastilla-falta">Falta</span>}
    </span>
  );
}

function Tallas({ estado }) {
  const { casa } = estado.roperiaVista;
  const texto = estado.busqueda.trim().toLowerCase();
  const faltan = faltanPorResidente(necesidades(estado.residentes, estado.roperia));
  const conFalta = estado.residentes.filter(r => faltan.has(r.id)).length;
  const soloFalta = estado.roperiaVista.soloFalta && conFalta > 0;
  const casas = [...new Set([...casasSugeridas, ...estado.residentes.map(r => r.casa)])].filter(c => estado.residentes.some(r => r.casa === c));
  const lista = estado.residentes
    .filter(r => casa === 'Todas' || r.casa === casa)
    .filter(r => !texto || r.nombre.toLowerCase().includes(texto))
    .filter(r => !soloFalta || faltan.has(r.id));

  return (
    <div className={`tabla ${soloFalta ? 'tallas-solo-falta' : ''}`}>
      <div className="tabla-header barra-tabla tallas-barra">
        <span className="barra-tabla-resumen"><b>{lista.length}</b> de {estado.residentes.length}</span>
        {casas.length > 1 && (
          <div className="filtros tallas-grupos" role="group" aria-label="Grupo">
            {['Todas', ...casas].map(c => (
              <button key={c} type="button" className={c === casa ? 'activo' : ''} onClick={() => cambiar(e => (e.roperiaVista.casa = c))}>{c}</button>
            ))}
          </div>
        )}
        {conFalta > 0 && (
          <button type="button" className={`btn-solo-falta ${soloFalta ? 'activo' : ''}`} aria-pressed={soloFalta} data-accion="solo-falta"
            onClick={() => cambiar(e => (e.roperiaVista.soloFalta = !e.roperiaVista.soloFalta))}>
            Solo a quienes les falta algo ({conFalta})
          </button>
        )}
        <button type="button" className="btn btn-verde" data-accion="agregar-talla" onClick={() => abrirResidente()}>+ Agregar</button>
      </div>

      <div className="tallas-fila fila-titulos"><span>NOMBRE</span><span>GRUPO</span><span>POLO</span><span>PANTALÓN</span><span>CALZADO</span><span>NOTA</span></div>
      {lista.map(r => (
        <button key={r.id} type="button" className="tallas-fila fila-boton" data-accion="editar-talla" onClick={() => abrirResidente(r.id)}>
          <b className="tallas-nombre">{r.nombre}</b>
          <span className="tallas-casa">{r.casa}</span>
          <span className="tallas-prendas">
            <Talla prenda="Polo" talla={r.polo} falta={faltan.get(r.id)?.has('polo')} />
            <Talla prenda="Pantalón" talla={r.pantalon} tipo={r.pantalonTipo} falta={faltan.get(r.id)?.has('pantalon')} />
            <Talla prenda="Calzado" talla={r.calzado} tipo={r.calzadoTipo} falta={faltan.get(r.id)?.has('calzado')} vacia="No requiere" />
            {!r.polo && !r.pantalon && !r.calzado && <span className="solo-movil talla-ninguna">Sin tallas todavía</span>}
          </span>
          <span className="tallas-nota">{r.nota}</span>
        </button>
      ))}
      {lista.length === 0 && <div className="vacio">{estado.residentes.length ? (soloFalta ? 'A nadie de aquí le falta nada' : 'Nadie con ese nombre') : 'Todavía no hay tallas: agrega la primera con "+ Agregar"'}</div>}
    </div>
  );
}

export function Roperia() {
  const estado = useEstado();
  const { pestana } = estado.roperiaVista;
  const arriba = <Pestanas actual={pestana} />;

  // Prendas es el inventario de siempre (con sus filtros), con las pestañas bajo el titulo
  if (pestana === 'prendas') return <Inventario categoria="Ropería" pestanas={arriba} />;
  return (
    <>
      <Encabezado titulo="Ropería" contador={estado.roperia.length} debajo={arriba} />
      {pestana === 'falta' ? <QueFalta estado={estado} /> : <Tallas estado={estado} />}
    </>
  );
}
