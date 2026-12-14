import { useEstado } from '../estado.js';
import { cambiar, movimientosDeInventario, descargarExcelInventario } from '../acciones.js';
import { filtrarInsumos, porVencer, bajoMinimo, nombreCategoria, inventarioDe, subcategoriasInventario } from '../logica/comunes.js';
import { filtrarInventario, chipsInventario, opcionesVence, opcionesLleva, opcionesStock, ordenesInventario, subcategoriaDe } from '../logica/inventario.js';
import { Encabezado, SinResultados, usePaginacion, Paginacion } from '../components/Comunes.jsx';
import { tamanosTarjetas } from '../logica/paginas.js';
import { BotonFiltros, Chips, PanelFiltros, CampoSelect, opcionesCon } from '../components/Filtros.jsx';
import { Desplegable } from '../components/Desplegable.jsx';
import { Tarjeta } from '../components/Tarjeta.jsx';
import { BotonExcel } from './Historial.jsx';

const elegirSubcategoria = valor => cambiar(e => (e.inventarioFiltros.subcategoria = valor));

// [valor, nombre, cuantos hay]
function opcionesSubcategoria(categoria, productos) {
  const cuantos = valor => productos.filter(p => subcategoriaDe(p) === valor).length;
  const sin = cuantos('sin');
  return [
    ['Todos', 'Todos', productos.length],
    ...subcategoriasInventario(categoria).map(([valor, texto]) => [valor, texto, cuantos(valor)]),
    ...(sin ? [['sin', 'Sin subcategoría', sin]] : []),
  ];
}

// computadora: entran en una fila. En celular ocupaban cuatro y va la lista desplegable junto al titulo
function PestanasSubcategoria({ opciones, actual }) {
  return (
    <div className="filtros pestanas-merch pestanas-subcategoria" role="tablist" aria-label="Subcategoría">
      {opciones.map(([valor, texto, n]) => (
        <button key={valor} type="button" role="tab" aria-selected={valor === actual} className={valor === actual ? 'activo' : ''} data-accion="subcategoria" data-subcategoria={valor} onClick={() => elegirSubcategoria(valor)}>
          {texto} <span className="filtro-numero">{n}</span>
        </button>
      ))}
    </div>
  );
}

// pagina de Alimentos, Salud, Higiene y Limpieza (y las prendas de Ropería)
// pestanas: las de Ropería, bajo el titulo
export function Inventario({ categoria, pestanas }) {
  const estado = useEstado();
  const productos = estado[inventarioDe(categoria).lista];
  // la ropa no vence: sin "Por vencer" ni filtros de fechas
  const vence = categoria !== 'Ropería';
  const filtroActivo = !vence && estado.filtro === 'Por vencer' ? 'Todos' : estado.filtro;
  const f = vence ? estado.inventarioFiltros : { ...estado.inventarioFiltros, vencimiento: 'Todos', lleva: 'Todos' };
  const lista = filtrarInventario(filtrarInsumos(productos, { ...estado, filtro: filtroActivo }), f);
  const chips = chipsInventario(f);
  const abierto = estado.filtrosAbiertos === 'inventarioFiltros';
  const unidades = [...new Set(productos.map(item => item.unidad))].sort((a, b) => a.localeCompare(b));
  const conteos = {
    'Por vencer': productos.filter(porVencer).length,
    'Stock bajo': productos.filter(bajoMinimo).length,
  };
  const conSubcategorias = subcategoriasInventario(categoria).length > 0;
  const subcategorias = opcionesSubcategoria(categoria, productos);
  const subcategoria = f.subcategoria ?? 'Todos';
  const pagina = usePaginacion('inventario', lista, tamanosTarjetas, JSON.stringify([categoria, f, estado.filtro, estado.busqueda]));
  const subExcel = conSubcategorias ? subcategoria : 'Todos';
  const movimientos = movimientosDeInventario(categoria, 'Todos', subExcel).cuantos;

  return (
    <div className="con-filtros con-filtros-inventario">
      <Encabezado
        titulo={nombreCategoria(categoria)}
        contador={productos.length}
        filtroActivo={filtroActivo}
        opcionesFiltro={vence ? undefined : ['Todos', 'Stock bajo']}
        conteos={conteos}
        extra={<>
          <BotonFiltros grupo="inventarioFiltros" activos={chips.length} abierto={abierto} />
          <BotonExcel hay={movimientos > 0} titulo={`Descargar en Excel los ${movimientos} movimientos de ${nombreCategoria(categoria)}${subExcel === 'Todos' ? '' : ' de esta subcategoría'}`} accion="descargar-inventario" descargar={() => descargarExcelInventario(categoria, 'Todos', subExcel)} />
        </>}
        debajo={pestanas}
        alLado={conSubcategorias && (
          <Desplegable variante="filtro" className="lista-encabezado" data-campo="subcategoria" aria-label="Subcategoría" opciones={subcategorias.map(([valor, texto, n]) => [valor, `${texto} (${n})`])} valor={subcategoria} onChange={elegirSubcategoria} />
        )}
      />
      {conSubcategorias && (
        <div className="merch-barra barra-subcategorias">
          <PestanasSubcategoria opciones={subcategorias} actual={subcategoria} />
        </div>
      )}
      {chips.length > 0 && <div className="chips-inventario"><Chips grupo="inventarioFiltros" chips={chips} /></div>}
      {lista.length
        ? <div className="grilla">{pagina.visibles.map(item => <Tarjeta key={item.id} item={item} categoria={categoria} />)}</div>
        : <SinResultados texto={!vence && productos.length === 0 ? 'Todavía no hay prendas: regístralas con el botón + → Registrar ingreso → Crear producto nuevo → Ropería.' : undefined} />}
      <Paginacion control={pagina.control} nombre="productos" />

      {abierto && (
        <PanelFiltros grupo="inventarioFiltros" resultados={lista.length}>
          {vence && <CampoSelect grupo="inventarioFiltros" campo="vencimiento" titulo="Vencimiento" opciones={opcionesVence} actual={f.vencimiento} />}
          {vence && <CampoSelect grupo="inventarioFiltros" campo="lleva" titulo="Lleva en el almacén (lo que no tiene fecha)" opciones={opcionesLleva} actual={f.lleva} />}
          <CampoSelect grupo="inventarioFiltros" campo="stock" titulo="Stock" opciones={opcionesStock} actual={f.stock} />
          <CampoSelect grupo="inventarioFiltros" campo="unidad" titulo="Se cuenta en" opciones={opcionesCon('Todos', unidades)} actual={f.unidad} />
          <CampoSelect grupo="inventarioFiltros" campo="orden" titulo="Ordenar por" opciones={vence ? ordenesInventario : ordenesInventario.filter(([o]) => o === 'nombre' || o === 'stock')} actual={f.orden} />
        </PanelFiltros>
      )}
    </div>
  );
}
