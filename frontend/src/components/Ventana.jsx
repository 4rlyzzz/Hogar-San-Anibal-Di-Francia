// la ventana abierta segun estado.modal.tipo
import { ModalMovimiento, ModalProducto, ModalAjuste, ModalUnir, ModalBaja, ModalElegir, ModalDonador, ModalUsuario, ModalClave, ModalMiUsuario, ModalArea, ModalEditarMinimo, ModalResidente } from './Modales.jsx';
import { ModalLoteManual, ModalLoteCodigo, ModalLoteVoz, ModalLoteLista, ModalLoteItem } from './Lote.jsx';
import { PanelProducto, PanelMovimiento, PanelDonador, PanelPersona, PanelActividad } from './Paneles.jsx';
import { MenuMas } from './MenuMas.jsx';
import { ModalEditarMerch, ModalPersona } from './Merch.jsx';
import { ModalPedidoRoperia, ModalTallaRoperia, ModalMinimosRoperia } from './Roperia.jsx';

const ventanas = {
  movimiento: ModalMovimiento,
  producto: ModalProducto,
  ajuste: ModalAjuste,
  unir: ModalUnir,
  baja: ModalBaja,
  elegir: ModalElegir,
  donador: ModalDonador,
  usuario: ModalUsuario,
  clave: ModalClave,
  'mi-usuario': ModalMiUsuario,
  'area-cuenta': ModalArea,
  persona: ModalPersona,
  'editar-merch': ModalEditarMerch,
  'editar-minimo': ModalEditarMinimo,
  residente: ModalResidente,
  'pedido-roperia': ModalPedidoRoperia,
  'talla-roperia': ModalTallaRoperia,
  'minimos-roperia': ModalMinimosRoperia,
  'lote-manual': ModalLoteManual,
  'lote-codigo': ModalLoteCodigo,
  'lote-voz': ModalLoteVoz,
  'lote-lista': ModalLoteLista,
  'lote-item': ModalLoteItem,
  'panel-producto': PanelProducto,
  'panel-movimiento': PanelMovimiento,
  'panel-donador': PanelDonador,
  'panel-persona': PanelPersona,
  'panel-actividad': PanelActividad,
  mas: MenuMas,
};

export function Ventana({ modal }) {
  const Componente = ventanas[modal.tipo];
  return Componente ? <Componente modal={modal} /> : null;
}
