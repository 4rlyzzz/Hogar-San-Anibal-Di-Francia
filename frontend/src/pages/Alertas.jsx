import { useEstado } from '../estado.js';
import { cambiar, miArea } from '../acciones.js';
import { inventarios, nombreCategoria } from '../logica/comunes.js';
import { areaDeAlertas, calcularAlertas, orden, grupos, coloresPrioridad } from '../logica/alertas.js';
import { tamanosAlertas } from '../logica/paginas.js';
import { Encabezado, usePaginacion, Paginacion } from '../components/Comunes.jsx';
import { Desplegable } from '../components/Desplegable.jsx';
import { FilaAlerta, GruposAlertas } from '../components/Alertas.jsx';

// un grupo (Urgente, Pronto o Para revisar) por paginas, para no bajar por toda la lista
function Grupo({ prioridad, alertas, area, elegida }) {
  const pagina = usePaginacion('alertas-' + prioridad, alertas, tamanosAlertas, area);
  return (
    <section className={`tabla alertas-grupo ${elegida ? 'elegida' : ''}`} aria-label={grupos[prioridad]}>
      <h2 className={`alertas-grupo-titulo ${coloresPrioridad[prioridad]}`}>{grupos[prioridad]} <b>{alertas.length}</b></h2>
      {alertas.length === 0 && <p className="alertas-grupo-vacio">Nada por ahora</p>}
      <div>{pagina.visibles.map(a => <FilaAlerta key={a.categoria + a.item.id} alerta={a} />)}</div>
      <Paginacion control={pagina.control} nombre={'alertas: ' + grupos[prioridad]} />
    </section>
  );
}

// en computadora cada grupo es una columna; en celular se ve uno a la vez y se elige con los botones
export function Alertas() {
  const estado = useEstado();
  const todas = calcularAlertas(estado);
  const area = estado.alertasArea ?? areaDeAlertas(miArea(), todas);
  const filas = todas.filter(a => area === 'Todas' || a.categoria === area);
  const hay = prioridad => filas.some(a => a.prioridad === prioridad);
  // si el grupo elegido quedo vacio, se ve el primero que tenga algo
  const elegida = hay(estado.alertasPrioridad) ? estado.alertasPrioridad : orden.find(hay);
  const opciones = [
    ['Todas', `Todas (${todas.length})`],
    ...inventarios.map(({ categoria }) => [categoria, `${nombreCategoria(categoria)} (${todas.filter(a => a.categoria === categoria).length})`]),
  ];

  return (
    <div className="pagina-alertas">
      <Encabezado
        titulo="Alertas"
        contador={filas.length}
        extra={<Desplegable variante="filtro" className="alertas-area" data-campo="alertasArea" aria-label="Ver las alertas de" opciones={opciones} valor={area} onChange={v => cambiar(e => (e.alertasArea = v))} />}
      />
      {filas.length === 0 ? <div className="vacio">Todo en orden, no hay alertas</div> : (
        <>
          <GruposAlertas alertas={filas} elegida={elegida} alElegir={p => cambiar(e => (e.alertasPrioridad = p))} />
          <div className="alertas-grupos">
            {orden.map(p => <Grupo key={p} prioridad={p} alertas={filas.filter(a => a.prioridad === p)} area={area} elegida={p === elegida} />)}
          </div>
        </>
      )}
    </div>
  );
}
