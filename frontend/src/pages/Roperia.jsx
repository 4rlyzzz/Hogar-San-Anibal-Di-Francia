// Ropería: ¿Qué falta? (lo que hay que pedir en donaciones), Prendas (el inventario por talla)
// y Tallas (la talla de cada residente, con la que se calcula lo que falta)
import { useState } from 'react';
import { useEstado } from '../estado.js';
import { cambiar, abrirResidente, mostrarToast } from '../acciones.js';
import { necesidades, textoPedido, casasSugeridas, textoQuienes, nombreFila } from '../logica/roperia.js';
import { Encabezado, TituloSeccion } from '../components/Comunes.jsx';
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
const colorEstado = { falta: 'rojo', justo: 'verde', sobra: 'azul' };

function QueFalta({ estado }) {
  const grupos = necesidades(estado.residentes, estado.roperia);
  const pedido = textoPedido(grupos);
  const [copiado, setCopiado] = useState(false);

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

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(`Necesitamos:\n${pedido.map(p => `- ${p}`).join('\n')}`);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      mostrarToast('No se pudo copiar: selecciona el texto y cópialo a mano');
    }
  };

  return (
    <>
      <div className={`panel roperia-pedido ${pedido.length ? '' : 'completo'}`}>
        <TituloSeccion codigo="!" color={pedido.length ? 'rojo' : 'verde'} titulo={pedido.length ? 'Para pedir en donaciones' : 'No falta nada'}
          detalle={`${estado.residentes.length} residentes · 1 prenda por persona`} />
        {pedido.length
          ? (
            <>
              <ul>{pedido.map(p => <li key={p}>{p}</li>)}</ul>
              <button type="button" className="btn btn-blanco" data-accion="copiar-pedido" onClick={copiar}>{copiado ? '✓ Copiado' : 'Copiar la lista'}</button>
            </>
          )
          : <p>Hay al menos una prenda de cada talla para cada residente.</p>}
      </div>

      <div className="roperia-grupos">
        {grupos.map(g => (
          <div key={g.prenda} className="tabla">
            <div className="tabla-header"><TituloSeccion codigo={g.titulo.slice(0, 2).toUpperCase()} color="rosa" titulo={g.titulo} detalle="" /></div>
            <div className="falta-fila fila-titulos"><span>PRENDA</span><span>LA USAN</span><span>HAY</span><span>ESTADO</span></div>
            {g.filas.map(f => (
              <div key={`${f.talla} ${f.tipo}`} className="falta-fila" title={f.quienes.join(', ')}>
                <b>{nombreFila(g.prenda, f)}</b>
                <span>{f.usan}</span>
                <span>{f.hay}</span>
                <span><span className={`pastilla ${colorEstado[f.estado]}`}>{textoEstado(f)}</span></span>
                <small className="falta-quienes">{f.usan ? `Para ${textoQuienes(f.quienes)}` : 'Nadie la usa'}</small>
              </div>
            ))}
            {g.filas.length === 0 && <div className="vacio">Sin tallas registradas</div>}
          </div>
        ))}
      </div>
    </>
  );
}

// ---------- Tallas ----------
// en celular van seguidas ("Polo: S", "Pantalón: 28 overol") y lo que no usa no se muestra
function Talla({ prenda, talla, tipo, vacia = '—' }) {
  return (
    <span className={`talla ${talla ? '' : 'talla-vacia'}`}>
      <span className="solo-movil">{prenda}: </span>
      {talla ? <b>{talla}</b> : vacia}{talla && tipo && <span className="talla-tipo"> {tipo}</span>}
    </span>
  );
}

function Tallas({ estado }) {
  const { casa } = estado.roperiaVista;
  const texto = estado.busqueda.trim().toLowerCase();
  const casas = [...new Set([...casasSugeridas, ...estado.residentes.map(r => r.casa)])].filter(c => estado.residentes.some(r => r.casa === c));
  const lista = estado.residentes
    .filter(r => casa === 'Todas' || r.casa === casa)
    .filter(r => !texto || r.nombre.toLowerCase().includes(texto));

  return (
    <div className="tabla">
      <div className="tabla-header barra-tabla tallas-barra">
        <span className="barra-tabla-resumen"><b>{lista.length}</b> de {estado.residentes.length}</span>
        {casas.length > 1 && (
          <div className="filtros tallas-grupos" role="group" aria-label="Grupo">
            {['Todas', ...casas].map(c => (
              <button key={c} type="button" className={c === casa ? 'activo' : ''} onClick={() => cambiar(e => (e.roperiaVista.casa = c))}>{c}</button>
            ))}
          </div>
        )}
        <button type="button" className="btn btn-verde" data-accion="agregar-talla" onClick={() => abrirResidente()}>+ Agregar</button>
      </div>

      <div className="tallas-fila fila-titulos"><span>NOMBRE</span><span>GRUPO</span><span>POLO</span><span>PANTALÓN</span><span>CALZADO</span><span>NOTA</span></div>
      {lista.map(r => (
        <button key={r.id} type="button" className="tallas-fila fila-boton" data-accion="editar-talla" onClick={() => abrirResidente(r.id)}>
          <b className="tallas-nombre">{r.nombre}</b>
          <span className="tallas-casa">{r.casa}</span>
          <span className="tallas-prendas">
            <Talla prenda="Polo" talla={r.polo} />
            <Talla prenda="Pantalón" talla={r.pantalon} tipo={r.pantalonTipo} />
            <Talla prenda="Calzado" talla={r.calzado} tipo={r.calzadoTipo} vacia="No requiere" />
            {!r.polo && !r.pantalon && !r.calzado && <span className="solo-movil talla-ninguna">Sin tallas todavía</span>}
          </span>
          <span className="tallas-nota">{r.nota}</span>
        </button>
      ))}
      {lista.length === 0 && <div className="vacio">{estado.residentes.length ? 'Nadie con ese nombre' : 'Todavía no hay tallas: agrega la primera con "+ Agregar"'}</div>}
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
