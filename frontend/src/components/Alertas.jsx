// piezas que usan la pagina Alertas y el resumen de Inicio
import { verProducto } from '../acciones.js';
import { nombreCategoria, colorCategoria } from '../logica/comunes.js';
import { orden, grupos, coloresPrioridad } from '../logica/alertas.js';
import { PastillasProblemas } from './Paneles.jsx';
import { iconoDe } from './secciones.js';

export function FilaAlerta({ alerta }) {
  const { item, categoria, problemas } = alerta;
  const Icono = iconoDe(categoria);
  return (
    <button className="aviso-fila fila-boton" data-accion="ver-producto" onClick={() => verProducto(categoria, item.id)}>
      <span className={`aviso-icono ${colorCategoria(categoria)}`} title={nombreCategoria(categoria)}><Icono /></span>
      <span className="aviso-texto">
        <b>{item.nombre}</b>
        <span className="aviso-problemas"><PastillasProblemas problemas={problemas} /></span>
      </span>
      <span className="opcion-flecha" aria-hidden="true">›</span>
    </button>
  );
}

// Urgente, Pronto y Para revisar con su numero; al tocar uno se ve ese grupo
// elegida: solo en la pagina Alertas
export function GruposAlertas({ alertas, elegida, alElegir }) {
  return (
    <div className="resumen-alertas">
      {orden.map(p => {
        const n = alertas.filter(a => a.prioridad === p).length;
        return (
          <button key={p} type="button" className={`${coloresPrioridad[p]} ${p === elegida ? 'elegida' : ''}`} aria-pressed={elegida ? p === elegida : undefined} disabled={n === 0} data-accion="grupo-alertas" data-prioridad={p} onClick={() => alElegir(p)}>
            <b>{n}</b>
            <span>{grupos[p]}</span>
          </button>
        );
      })}
    </div>
  );
}
