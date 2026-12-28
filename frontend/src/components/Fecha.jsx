// campo de fecha con el estilo de la app: se escribe o se elige en el calendario
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { diasSemana, isoDe, isoDeTexto, nombresMes, semanasDelMes, textoDeIso, conBarras } from '../logica/fechas.js';
import { estado } from '../estado.js';
import { IconoAgenda } from '../assets/iconos.jsx';

// en el celular solo se elige: el teclado taparia el calendario
const tactil = () => window.matchMedia?.('(pointer: coarse)').matches ?? false;

// caja de texto con su cuadro flotante; valor: lo que se guarda en el formulario
function CampoConCuadro({ id, nombre = id, valor, texto, ejemplo, Icono, alEscribir, desactivado = false, children }) {
  const [abierto, setAbierto] = useState(false);
  const [lugar, setLugar] = useState(null);
  const campo = useRef(null);
  const cuadro = useRef(null);
  const cerrar = () => setAbierto(false);

  // debajo del campo, o arriba si no entra
  useLayoutEffect(() => {
    if (!abierto) return;
    const ubicar = () => {
      const r = campo.current.getBoundingClientRect();
      const { offsetHeight: alto, offsetWidth: ancho } = cuadro.current;
      const top = r.bottom + 4 + alto <= window.innerHeight - 8 ? r.bottom + 4 : Math.max(8, r.top - alto - 4);
      setLugar({ top, left: Math.max(8, Math.min(r.left, window.innerWidth - ancho - 8)) });
    };
    ubicar();
    window.addEventListener('resize', ubicar);
    window.addEventListener('scroll', ubicar, true);
    const afuera = e => {
      if (!campo.current?.contains(e.target) && !cuadro.current?.contains(e.target)) cerrar();
    };
    document.addEventListener('pointerdown', afuera);
    return () => {
      window.removeEventListener('resize', ubicar);
      window.removeEventListener('scroll', ubicar, true);
      document.removeEventListener('pointerdown', afuera);
      setLugar(null);
    };
  }, [abierto]);

  // al elegir se avisa al formulario, para que quite el error del campo
  const primeraVez = useRef(true);
  useEffect(() => {
    if (primeraVez.current) primeraVez.current = false;
    else campo.current?.dispatchEvent(new Event('input', { bubbles: true }));
  }, [valor]);

  const abrir = () => {
    if (!desactivado) setAbierto(true);
  };
  return (
    <div className="campo-cuadro" ref={campo}>
      <input id={id} type="text" inputMode="numeric" autoComplete="off" placeholder={ejemplo} value={texto} readOnly={tactil()} disabled={desactivado} data-valor={valor} aria-haspopup="dialog" aria-expanded={abierto}
        onClick={abrir} onChange={e => alEscribir(e.target.value)} onBlur={e => !cuadro.current?.contains(e.relatedTarget) && cerrar()}
        onKeyDown={e => {
          if (e.key === 'ArrowDown') abrir();
          if (e.key !== 'Escape' || !abierto) return;
          // que no cierre tambien la ventana
          e.preventDefault();
          e.stopPropagation();
          cerrar();
        }} />
      <Icono />
      {nombre && <input type="hidden" name={nombre} value={valor} disabled={desactivado} />}
      {abierto && createPortal(
        <div ref={cuadro} className="cuadro-flotante" role="dialog" aria-label="Elegir" style={lugar ?? { visibility: 'hidden' }} onMouseDown={e => e.preventDefault()}>{children(cerrar)}</div>,
        document.body,
      )}
    </div>
  );
}

// tocar el titulo muestra los años y despues los meses: para un nacimiento no hay que pasar mes por mes
function Calendario({ elegido, min, max, inicio, alElegir }) {
  const [[anio, mes], setMes] = useState(() => (elegido || inicio).split('-').map((n, i) => Number(n) - i));
  const [vista, setVista] = useState('dias');
  const hoy = isoDe(new Date());
  const paso = { dias: 0, meses: 1, anios: 12 }[vista];
  const mover = n => {
    const d = paso ? new Date(anio + n * paso, mes, 1) : new Date(anio, mes + n, 1);
    setMes([d.getFullYear(), d.getMonth()]);
  };
  const primerAnio = anio - (anio % 12);
  const fuera = (desde, hasta = desde) => (min && hasta < min) || (max && desde > max);
  const dos = n => String(n).padStart(2, '0');
  const titulo = { dias: `${nombresMes[mes]} ${anio}`, meses: anio, anios: `${primerAnio} – ${primerAnio + 11}` }[vista];
  return (
    <>
      <header>
        <button type="button" className="paginacion-flecha" aria-label="Anterior" onClick={() => mover(-1)}>‹</button>
        <button type="button" className="calendario-titulo" data-accion="elegir-anio" onClick={() => setVista(vista === 'dias' ? 'anios' : 'dias')}>{titulo} <span aria-hidden="true">▾</span></button>
        <button type="button" className="paginacion-flecha" aria-label="Siguiente" onClick={() => mover(1)}>›</button>
      </header>
      {vista === 'dias' && (
        <div className="calendario-dias">
          {diasSemana.map(d => <small key={d}>{d}</small>)}
          {semanasDelMes(anio, mes).flat().map(({ iso, numero, delMes }) => (
            <button key={iso} type="button" data-dia={iso} disabled={fuera(iso)} aria-pressed={iso === elegido} aria-label={textoDeIso(iso)}
              className={`${delMes ? '' : 'otro-mes'} ${iso === elegido ? 'elegido' : ''} ${iso === hoy ? 'hoy' : ''}`} onClick={() => alElegir(iso)}>{numero}</button>
          ))}
        </div>
      )}
      {vista === 'anios' && (
        <div className="calendario-grupos">
          {Array.from({ length: 12 }, (_, i) => primerAnio + i).map(a => (
            <button key={a} type="button" data-anio={a} disabled={fuera(`${a}-01-01`, `${a}-12-31`)} className={a === anio ? 'elegido' : ''} onClick={() => { setMes([a, mes]); setVista('meses'); }}>{a}</button>
          ))}
        </div>
      )}
      {vista === 'meses' && (
        <div className="calendario-grupos">
          {nombresMes.map((nombre, m) => (
            <button key={nombre} type="button" data-mes={m} disabled={fuera(`${anio}-${dos(m + 1)}-01`, `${anio}-${dos(m + 1)}-31`)} className={m === mes ? 'elegido' : ''} onClick={() => { setMes([anio, m]); setVista('dias'); }}>{nombre.slice(0, 3)}</button>
          ))}
        </div>
      )}
    </>
  );
}

// lo que se dejo a medias en esta ventana, si se vuelve a ella
const aMedias = id => estado.modal?.borrador?.[id];

// valor/onChange: cuando lo maneja el padre (los filtros); si no, se lee del formulario con su name
export function CampoFecha({ id, nombre, inicial, valor, onChange, min, max, desactivado }) {
  const [texto, setTexto] = useState(() => textoDeIso(valor ?? aMedias(id) ?? inicial));
  const [visto, setVisto] = useState(valor);
  const iso = isoDeTexto(texto);
  const hoy = isoDe(new Date());
  // cambio desde afuera (quitar el filtro)
  if (valor !== visto) {
    setVisto(valor);
    if (valor !== iso) setTexto(textoDeIso(valor));
  }
  if (desactivado && texto) setTexto('');
  const poner = nuevo => {
    setTexto(nuevo);
    const fecha = isoDeTexto(nuevo);
    if ((fecha || !nuevo) && fecha !== valor) onChange?.(fecha);
  };
  return (
    // a medio escribir se manda lo escrito: el formulario avisa que no es una fecha
    <CampoConCuadro id={id} nombre={nombre} desactivado={desactivado} valor={iso || texto} texto={texto} ejemplo="dd/mm/aaaa" Icono={IconoAgenda} alEscribir={t => poner(conBarras(t, texto))}>
      {cerrar => {
        const elegir = nuevo => {
          poner(textoDeIso(nuevo));
          cerrar();
        };
        return (
          <>
            <Calendario key={iso} elegido={iso} inicio={hoy} min={min} max={max} alElegir={elegir} />
            <footer>
              <button type="button" className="link" onClick={() => elegir('')}>Borrar</button>
              <button type="button" className="link" data-accion="hoy" disabled={(min && hoy < min) || (max && hoy > max)} onClick={() => elegir(hoy)}>Hoy</button>
            </footer>
          </>
        );
      }}
    </CampoConCuadro>
  );
}
