import { useState } from 'react';
import { useEstado } from '../estado.js';
import { IconoDescargar } from '../assets/iconos.jsx';
import { verMovimiento, descargarExcelHistorial, cambiarFiltro } from '../acciones.js';
import { nombreCategoria, nombresCategoria, colorCategoria, textoCambio, textoStock, textoDetalle, mediosPago } from '../logica/comunes.js';
import { filtrarHistorial, opcionesDe, chipsHistorial, subcategoriasDe, subcategoriaDeFila, subcategoriasHistorial } from '../logica/historial.js';
import { tiposMerch, ordenTipos, tipoDeMovimiento } from '../logica/merch.js';
import { opcionesPorCasa } from '../logica/roperia.js';
import { Encabezado, clasesMovimiento, usePaginacion, Paginacion } from '../components/Comunes.jsx';
import { tamanosTabla } from '../logica/paginas.js';
import { BotonFiltros, PanelFiltros, CampoSelect, CampoFecha, Chips, opcionesCon } from '../components/Filtros.jsx';

// boton de descarga: se desactiva mientras se crea el archivo
// accion: nombre para las pruebas (data-accion)
export function BotonExcel({ hay, titulo, accion, descargar }) {
  const [creando, setCreando] = useState(false);
  return (
    <button
      className="btn-descargar"
      data-accion={accion}
      disabled={!hay || creando}
      title={titulo}
      aria-label={titulo}
      onClick={async () => {
        setCreando(true);
        await descargar();
        setCreando(false);
      }}
    >
      <IconoDescargar /><span className="btn-descargar-texto"><span className="solo-desktop">Descargar </span>Excel</span>
    </button>
  );
}

const ordenes = [['recientes', 'Más recientes primero'], ['antiguos', 'Más antiguos primero']];

export function Historial() {
  const estado = useEstado();
  const f = estado.historialFiltros;
  const filas = filtrarHistorial(estado);
  const ingresos = filas.filter(x => x.movimiento === 'Ingreso').length;

  // los productos se acotan a la categoria elegida
  const paraProductos = estado.historial.filter(x => {
    if (f.categoria !== 'Todos' && x.categoria !== f.categoria) return false;
    if (f.tipoMerch === 'Todos' && f.subcategoria === 'Todos') return true;
    const t = tipoDeMovimiento(x, estado.merch);
    return (f.tipoMerch === 'Todos' || t.tipoMerch === f.tipoMerch) && (f.subcategoria === 'Todos' || subcategoriaDeFila(x, estado) === f.subcategoria);
  });
  const subcategorias = subcategoriasDe(f.tipoMerch);
  const subcategoriasCategoria = subcategoriasHistorial(f.categoria);
  const chips = chipsHistorial(f);
  // "para quien" solo en Salud y Ropería
  const ninos = ['Todos', 'Salud', 'Ropería'].includes(f.categoria) ? opcionesDe(estado.historial, 'para') : [];
  const conMerch = f.categoria === 'Merchandising' || (f.categoria === 'Todos' && estado.historial.some(x => x.categoria === 'Merchandising'));
  const sinMerch = f.categoria !== 'Todos' && f.categoria !== 'Merchandising';
  const abierto = estado.filtrosAbiertos === 'historialFiltros';
  const antiguos = f.orden === 'antiguos';
  // el Excel lleva todo lo filtrado; la pantalla, una pagina
  const pagina = usePaginacion('historial', filas, tamanosTabla, JSON.stringify([f, estado.busqueda]));

  return (
    <>
      <Encabezado titulo="Historial" contador={estado.historial.length} />

      <div className="con-filtros">
        <div className="tabla">
          <div className="tabla-header barra-tabla">
            <span className="barra-tabla-resumen">
              <b>{filas.length}</b> movimientos<span className="solo-desktop"> · {ingresos} ingresos · {filas.length - ingresos} salidas</span>
              <span className="barra-tabla-orden"> · {antiguos ? 'Más antiguos primero' : 'Más recientes primero'}</span>
            </span>
            <BotonFiltros grupo="historialFiltros" activos={chips.length} abierto={abierto} />
            <BotonExcel hay={filas.length > 0} titulo="Descargar lo filtrado en Excel" accion="descargar-historial" descargar={descargarExcelHistorial} />
            <Chips grupo="historialFiltros" chips={chips} />
          </div>

          <div className="fila fila-titulos">
            <span>
              <button className="titulo-orden activo" data-accion="ordenar-fecha" title="Cambiar el orden" onClick={() => cambiarFiltro('historialFiltros', 'orden', antiguos ? 'recientes' : 'antiguos', ordenes.map(([v]) => v))}>
                FECHA {antiguos ? '↑' : '↓'}
              </button>
            </span><span>INSUMO</span><span>CATEGORÍA</span><span>MOVIMIENTO</span><span>CANTIDAD</span><span>STOCK</span><span>DETALLE</span><span>RESPONSABLE</span>
          </div>

          {pagina.visibles.map(fila => {
            const indice = estado.historial.indexOf(fila);
            return (
              <button key={indice} className={`fila fila-boton ${clasesMovimiento[fila.movimiento]}`} data-accion="ver-movimiento" onClick={() => verMovimiento(indice)}>
                <span className="fila-fecha">{fila.fecha}</span>
                <span className="fila-insumo">{fila.insumo}</span>
                <span className="fila-categoria"><span className={`pastilla ${colorCategoria(fila.categoria)}`}>{nombreCategoria(fila.categoria)}</span></span>
                <span className="fila-movimiento">● {fila.movimiento}</span>
                <span className="fila-cantidad">{textoCambio(fila)}</span>
                <span className="fila-saldo" title="Stock antes → después de este movimiento">{textoStock(fila)}</span>
                <span className={`fila-detalle ${fila.inicial ? 'inicial' : ''}`}>{textoDetalle(fila)}</span>
                <span className="fila-responsable">{fila.responsable}</span>
              </button>
            );
          })}

          {filas.length === 0 && <div className="vacio">Ningún movimiento coincide con los filtros</div>}
          <Paginacion control={pagina.control} nombre="movimientos" />
        </div>

        {abierto && (
          <PanelFiltros grupo="historialFiltros" resultados={filas.length}>
            <CampoSelect grupo="historialFiltros" campo="orden" titulo="Ordenar por fecha" opciones={ordenes} actual={f.orden} />
            <CampoSelect grupo="historialFiltros" campo="movimiento" titulo="Movimiento" opciones={[['Todos', 'Todos'], ['Ingreso', 'Solo ingresos'], ['Salida', 'Solo salidas'], ['Ajuste', 'Solo ajustes']]} actual={f.movimiento} />
            <CampoSelect grupo="historialFiltros" campo="categoria" titulo="Categoría" opciones={opcionesCon('Todas', Object.entries(nombresCategoria))} actual={f.categoria} />
            {f.categoria === 'Merchandising' && (
              <>
                <CampoSelect grupo="historialFiltros" campo="tipoMerch" titulo="Tipo de merchandising" opciones={opcionesCon('Todos', ordenTipos.map(t => [t, tiposMerch[t].nombre]))} actual={f.tipoMerch} />
                {subcategorias.length > 0 && (
                  <CampoSelect grupo="historialFiltros" campo="subcategoria" titulo="Subcategoría" opciones={opcionesCon('Todas', subcategorias)} actual={f.subcategoria} />
                )}
              </>
            )}
            {subcategoriasCategoria.length > 0 && (
              <CampoSelect grupo="historialFiltros" campo="subcategoria" titulo="Subcategoría" opciones={opcionesCon('Todas', subcategoriasCategoria)} actual={f.subcategoria} />
            )}
            <CampoSelect grupo="historialFiltros" campo="responsable" titulo="Responsable" opciones={opcionesCon('Todos', opcionesDe(estado.historial, 'responsable'))} actual={f.responsable} />
            <CampoSelect grupo="historialFiltros" campo="producto" titulo="Producto" opciones={opcionesCon('Todos', opcionesDe(paraProductos, 'insumo'))} actual={f.producto} buscar="Buscar producto" />
            {ninos.length > 0 && <CampoSelect grupo="historialFiltros" campo="para" titulo="Para (niño/a)" opciones={opcionesCon('Todos', estado.residentes.length || ninos.some(n => / \(.+\)$/.test(n)) ? opcionesPorCasa(ninos, estado.residentes) : ninos)} actual={f.para} buscar="Buscar niño" />}
            {f.categoria !== 'Merchandising' && (
              <>
                <CampoSelect grupo="historialFiltros" campo="donador" titulo="Donador" opciones={opcionesCon('Todos', opcionesDe(estado.historial, 'donador'))} actual={f.donador} buscar="Buscar donador" />
                <CampoSelect grupo="historialFiltros" campo="actividad" titulo="Actividad de donación" opciones={opcionesCon('Todas', opcionesDe(estado.historial, 'actividad'))} actual={f.actividad} buscar="Buscar actividad" />
              </>
            )}
            {conMerch && !sinMerch && (
              <>
                <CampoSelect grupo="historialFiltros" campo="proveedor" titulo="Proveedor" opciones={opcionesCon('Todos', opcionesDe(estado.historial, 'proveedor'))} actual={f.proveedor} buscar="Buscar proveedor" />
                <CampoSelect grupo="historialFiltros" campo="comprador" titulo="Comprador" opciones={opcionesCon('Todos', opcionesDe(estado.historial, 'comprador'))} actual={f.comprador} buscar="Buscar comprador" />
                <CampoSelect grupo="historialFiltros" campo="medioPago" titulo="Medio de pago" opciones={opcionesCon('Todos', mediosPago)} actual={f.medioPago} />
              </>
            )}
            <div className="campos-dos">
              <CampoFecha grupo="historialFiltros" campo="desde" titulo="Desde" actual={f.desde} />
              <CampoFecha grupo="historialFiltros" campo="hasta" titulo="Hasta" actual={f.hasta} />
            </div>
          </PanelFiltros>
        )}
      </div>
    </>
  );
}
