import { useEstado } from '../estado.js';
import { cambiar } from '../acciones.js';
import { filtrarInsumos, porVencer, bajoMinimo, nombreCategoria, inventarioDe, subcategoriasInventario } from '../logica/comunes.js';
import { filtrarInventario, chipsInventario, opcionesVence, opcionesLleva, opcionesStock, ordenesInventario, subcategoriaDe } from '../logica/inventario.js';
import { Encabezado, SinResultados, usePaginacion, Paginacion } from '../components/Comunes.jsx';
import { tamanosTarjetas } from '../logica/paginas.js';
import { BotonFiltros, Chips, PanelFiltros, CampoSelect, opcionesCon } from '../components/Filtros.jsx';
import { Tarjeta } from '../components/Tarjeta.jsx';

function PestanasSubcategoria({ categoria, productos, actual }) {
  const subs = subcategoriasInventario(categoria);
  const sin = productos.filter(p => subcategoriaDe(p) === 'sin').length;
  const pestanas = [['Todos', 'Todos'], ...subs, ...(sin ? [['sin', 'Sin subcategoría']] : [])];
  return (
    <div className="filtros pestanas-merch pestanas-subcategoria" role="tablist" aria-label="Subcategoría">
      {pestanas.map(([valor, texto]) => {
        const n = valor === 'Todos' ? productos.length : productos.filter(p => subcategoriaDe(p) === valor).length;
        return (
          <button key={valor} type="button" role="tab" aria-selected={valor === actual} className={valor === actual ? 'activo' : ''} data-accion="subcategoria" data-subcategoria={valor}
            onClick={() => cambiar(e => (e.inventarioFiltros.subcategoria = valor))}>
            {texto} <span className="filtro-numero">{n}</span>
          </button>
        );
      })}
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
  const pagina = usePaginacion('inventario', lista, tamanosTarjetas, JSON.stringify([categoria, f, estado.filtro, estado.busqueda]));

  return (
    <div className="con-filtros con-filtros-inventario">
      <Encabezado
        titulo={nombreCategoria(categoria)}
        contador={productos.length}
        filtroActivo={filtroActivo}
        opcionesFiltro={vence ? undefined : ['Todos', 'Stock bajo']}
        conteos={conteos}
        extra={<BotonFiltros grupo="inventarioFiltros" activos={chips.length} abierto={abierto} />}
        debajo={pestanas}
      />
      {subcategoriasInventario(categoria).length > 0 && (
        <div className="merch-barra">
          <PestanasSubcategoria categoria={categoria} productos={productos} actual={f.subcategoria ?? 'Todos'} />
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
