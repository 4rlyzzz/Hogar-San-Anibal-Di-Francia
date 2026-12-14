import { useEstado } from '../estado.js';
import { usuario } from '../data/datos.js';
import { IconoEditar, IconoHistorial, IconoSalir } from '../assets/iconos.jsx';
import { abrirArea, abrirClave, abrirMiUsuario, esAdmin, miArea, miCuenta, miUsuario, salir, verActividad } from '../acciones.js';
import { Encabezado } from '../components/Comunes.jsx';
import { actividadDe, coloresActividad } from '../logica/actividad.js';
import { textoFecha } from '../logica/comunes.js';

// accion: si no tiene, el dato solo se lee
function Dato({ titulo, valor, nota, accion, nombreAccion }) {
  return (
    <div className="perfil-dato">
      <span className="perfil-dato-titulo">{titulo}</span>
      <span className="perfil-dato-valor">{valor}{nota && <small>{nota}</small>}</span>
      {accion && <button className="btn-mini" data-accion={nombreAccion} aria-label={`Cambiar ${titulo.toLowerCase()}`} onClick={accion}><IconoEditar /> Cambiar</button>}
    </div>
  );
}

// lo ultimo que registro; en celular se abre con el boton "Mi actividad"
function UltimaActividad({ items }) {
  return (
    <div className="panel perfil-actividad">
      <div className="titulo-seccion">
        <h2>Mi actividad</h2>
        <span className="titulo-seccion-detalle" />
        {items.length > 0 && <button className="link" data-accion="mi-actividad" onClick={() => verActividad(usuario.id)}>Ver todo →</button>}
      </div>
      {items.length === 0 ? <div className="vacio">Todavía no hay actividad</div> : (
        <ul>
          {items.slice(0, 5).map((a, i) => (
            <li key={i} className="actividad-item">
              <span className={`actividad-punto ${coloresActividad[a.accion] || 'gris'}`} />
              <div><b>{a.texto}</b>{a.detalle && <small>{a.detalle}</small>}</div>
              <span className="actividad-hora">{textoFecha(a.fecha)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// los datos de quien entro: lo que puede cambiar por su cuenta lleva su boton
export function Perfil() {
  const estado = useEstado();
  const admin = esAdmin();
  const items = actividadDe(estado, miCuenta());
  const ingresos = items.filter(a => a.accion === 'ingreso').length;
  const salidas = items.filter(a => a.accion === 'salida').length;
  return (
    <div className="perfil">
      <Encabezado titulo="Mi perfil" />

      <div className="panel perfil-cabecera">
        <div className="avatar">{usuario.iniciales}</div>
        <div>
          <b>{usuario.nombre}</b>
          <span className={`pastilla ${admin ? 'verde' : 'gris'}`}>{usuario.rol}</span>
        </div>
        <div className="perfil-numeros">
          <div><b>{ingresos}</b><span>ingresos</span></div>
          <div><b>{salidas}</b><span>salidas</span></div>
          <div><b>{items.length - ingresos - salidas}</b><span>otras acciones</span></div>
        </div>
      </div>

      <div className="perfil-columnas">
        <div className="perfil-datos">
          <div className="tabla">
            <Dato titulo="Usuario" valor={`@${miUsuario()}`} nota="Para entrar a la app" accion={abrirMiUsuario} nombreAccion="cambiar-mi-usuario" />
            <Dato titulo="Contraseña" valor="••••••••" accion={() => abrirClave()} nombreAccion="cambiar-mi-clave" />
            <Dato titulo="Área" valor={miArea() || 'Sin área'} nota={admin ? null : 'La cambia un administrador'} accion={admin ? () => abrirArea(usuario.id) : null} nombreAccion="cambiar-area" />
          </div>

          <div className="tabla">
            <button className="perfil-opcion perfil-ver-actividad fila-boton" data-accion="mi-actividad" onClick={() => verActividad(usuario.id)}>
              <IconoHistorial /> <span>Mi actividad<small>Lo que registraste en la app</small></span> <span className="opcion-flecha" aria-hidden="true">›</span>
            </button>
            <button className="perfil-opcion perfil-salir fila-boton" data-accion="salir" onClick={salir}><IconoSalir /> <span>Cerrar sesión</span></button>
          </div>
        </div>
        <UltimaActividad items={items} />
      </div>
    </div>
  );
}
