// celular: el boton "Más" de la barra de abajo. Muestra juntas todas las secciones que no estan en la barra
import { cerrarModal, irA } from '../acciones.js';
import { estado } from '../estado.js';
import { colorCategoria } from '../logica/comunes.js';
import { Fondo } from './Formulario.jsx';
import { enBarra, seccionesVisibles } from './secciones.js';

export function MenuMas() {
  const lista = seccionesVisibles().filter(s => !enBarra.includes(s.nombre));
  const grupos = [...new Set(lista.map(s => s.grupo))];
  return (
    <Fondo panel>
      <aside className="panel-actividad menu-mas" aria-label="Todas las secciones">
        <div className="panel-actividad-cabecera">
          <div className="modal-titulo">Todas las secciones</div>
          <button type="button" className="btn-cerrar" data-accion="cerrar-modal" onClick={cerrarModal} aria-label="Cerrar">×</button>
        </div>
        <div className="menu-mas-cuerpo">
          {grupos.map(grupo => (
            <section key={grupo}>
              <h3>{grupo}</h3>
              <div className="menu-mas-grupo">
                {lista.filter(s => s.grupo === grupo).map(s => (
                  <button
                    key={s.nombre}
                    className={s.nombre === estado.seccion ? 'activo' : ''}
                    data-accion="seccion"
                    data-seccion={s.nombre}
                    onClick={() => { cerrarModal(); irA(s.nombre); }}
                  >
                    <span className={`aviso-icono ${colorCategoria(s.nombre)}`}><s.Icono /></span>
                    {s.nombre}
                  </button>
                ))}
              </div>
            </section>
          ))}
        </div>
      </aside>
    </Fondo>
  );
}
