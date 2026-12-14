import { IconoAlerta, IconoObjetivo, IconoDonar } from '../assets/iconos.jsx';
import { nombreCategoria } from '../logica/comunes.js';
import { fechaVence } from '../logica/lotes.js';
import { esMerch } from '../logica/merch.js';
import { irA, verProducto } from '../acciones.js';

// recuadro de Inicio cuando un producto se va a desperdiciar
// otros: cuantos productos mas estan en riesgo (se ven en Alertas)
export function AlertaSobrestock({ riesgo, otros }) {
  const { item, categoria, dias, vence, cantidad, consumo, excedente, usado, periodo } = riesgo;
  const merch = esMerch(categoria);
  const pctConsumo = Math.round(consumo / cantidad * 100);
  const grados = Math.round(dias / 30 * 360);
  const enDias = `${dias} ${dias === 1 ? 'día' : 'días'}`;
  // si solo vence una parte del stock, se dice cuanto
  const cuanto = cantidad < item.cantidad ? `${cantidad} de ${item.cantidad} ${item.unidad} por vencer` : `${cantidad} ${item.unidad}`;
  const ritmo = usado > 0
    ? `En los últimos ${periodo} días ${merch ? 'se vendió' : 'se usó'}: ${usado} ${item.unidad}.`
    : `En los últimos ${periodo} días no ${merch ? 'se vendió' : 'se usó'} nada.`;

  return (
    <div className="alerta-contenedor en-pagina">
      <div className="alerta">
        <div className="alerta-header">
          <IconoAlerta />
          <div>
            <div className="alerta-titulo">Riesgo de Desperdicio por Sobrestock</div>
            <div className="alerta-sub">Alerta prioritaria · {nombreCategoria(categoria)}</div>
          </div>
        </div>

        <div className="alerta-cuerpo">
          <div className="producto">
            <div>
              <button type="button" className="producto-nombre producto-enlace" data-accion="ver-producto" onClick={() => verProducto(categoria, item.id)}>{item.nombre}</button>
              <div className="producto-meta">{cuanto}</div>
            </div>
            <div className="vencimiento">
              <div className="anillo" style={{ background: `conic-gradient(#e07b28 0deg ${grados}deg, #f4e3cf ${grados}deg 360deg)` }}>
                <div className="anillo-centro">
                  <b>{dias}</b>
                  <span>{dias === 1 ? 'DÍA' : 'DÍAS'}</span>
                </div>
              </div>
              <div className="vencimiento-texto">
                <b>Vence en {enDias}</b>
                <span>{fechaVence(vence)}</span>
              </div>
            </div>
          </div>

          <div className="comparacion">
            <div className="comparacion-titulo">
              <span>{merch ? 'Venta estimada' : 'Consumo estimado'} vs. excedente</span>
              <span className="mono">en {item.unidad}</span>
            </div>
            <div className="comparacion-fila">
              <span className="comparacion-label">{merch ? 'Se vendería' : 'Consumo del hogar'}</span>
              <div className="comparacion-barra"><div className="verde" style={{ width: `${pctConsumo}%` }} /></div>
              <span className="comparacion-valor texto-verde">{consumo} {item.unidad}</span>
            </div>
            <div className="comparacion-fila">
              <span className="comparacion-label">Excedente en riesgo</span>
              <div className="comparacion-barra"><div className="naranja-fuerte" style={{ width: `${100 - pctConsumo}%` }} /></div>
              <span className="comparacion-valor texto-naranja">{excedente} {item.unidad}</span>
            </div>
            <p>{ritmo} A ese ritmo, {excedente} {item.unidad} vencerían sin {merch ? 'venderse' : 'usarse'}.</p>
          </div>
        </div>

        <div className="alerta-acciones">
          <span className="rotulo">RECOMENDACIONES</span>
          <div className="consejos">
            <div className="consejo consejo-naranja">
              <IconoObjetivo />
              <b>{merch ? 'Vender primero' : 'Priorizar consumo interno'}</b>
            </div>
            <div className="consejo consejo-verde">
              <IconoDonar />
              <b>Donar excedente</b>
            </div>
          </div>
          {otros > 0 && (
            <button type="button" className="link alerta-otros" data-accion="seccion" data-seccion="Alertas" onClick={() => irA('Alertas')}>
              {otros === 1 ? '1 producto más en riesgo' : `${otros} productos más en riesgo`} →
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
