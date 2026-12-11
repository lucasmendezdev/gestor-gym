// Configuración (solo dueño): negocio, planes, descuentos, recargos, plantillas, equipo, medios de pago y categorías.
import { crear } from '../comun.js?v=25';
import { vistaPlanes } from './planes.js?v=25';
import { vistaListaSimple, CFG_MEDIOS, CFG_CATEGORIAS } from './lista_simple.js?v=25';
import { vistaNegocio } from './config_negocio.js?v=25';
import { vistaPlantillas } from './config_plantillas.js?v=25';
import { vistaDescuentos } from './config_descuentos.js?v=25';
import { vistaRecargos } from './config_recargos.js?v=25';
import { vistaEquipo } from './config_equipo.js?v=25';
import { vistaIdentidad } from './config_identidad.js?v=25';

const SUBVISTAS = {
  negocio: vistaNegocio, identidad: vistaIdentidad, plantillas: vistaPlantillas, descuentos: vistaDescuentos, recargos: vistaRecargos, equipo: vistaEquipo,
};

const SOLO_FULL = ['descuentos', 'recargos', 'plantillas'];

export function vistaConfiguracion(contenedor, ctx, params) {
  const base = ctx.edicion === 'base';
  if (base && SOLO_FULL.includes(params[0])) {
    contenedor.replaceChildren(crear('div', { class: 'tarjeta vacia', id: 'solo-full' },
      crear('h2', {}, 'Función del Plan Full'),
      crear('p', {}, 'Esta pantalla no está incluida en el Plan Base.'),
      crear('a', { href: '#/configuracion', class: 'boton secundario' }, 'Volver a Configuración')));
    return;
  }
  const MENU = [['negocio', 'Datos del negocio'], ['identidad', 'Identidad (logo y color)'], ['planes', 'Planes'],
    ...(base ? [] : [['descuentos', 'Descuentos y paquetes'], ['recargos', 'Recargos por mora'], ['plantillas', 'Mensajes de aviso']]),
    ['equipo', base ? 'Usuario de recepción' : 'Equipo y accesos'], ['medios', 'Medios de pago'], ['categorias', 'Categorías de gasto']];
  const subvista = params[0] === 'planes' ? (c) => vistaPlanes(c, ctx)
    : params[0] === 'medios' ? (c) => vistaListaSimple(c, ctx, CFG_MEDIOS)
    : params[0] === 'categorias' ? (c) => vistaListaSimple(c, ctx, CFG_CATEGORIAS)
    : SUBVISTAS[params[0]] ? (c) => SUBVISTAS[params[0]](c, ctx) : null;
  if (subvista) {
    // En PC se ve el menú de Configuración a la izquierda y la pantalla elegida a la derecha.
    const detalle = crear('div', { class: 'config-detalle' });
    const menu = crear('nav', { class: 'config-menu', 'aria-label': 'Configuración' },
      MENU.map(([id, t]) => crear('a', { href: '#/configuracion/' + id, 'aria-current': id === params[0] ? 'page' : null }, t)));
    contenedor.replaceChildren(crear('div', { class: 'config-maestro' }, menu, detalle));
    return subvista(detalle);
  }
  const link = (id, href, t, d) => crear('a', { href, class: 'tarjeta enlace-tarjeta', id }, crear('strong', {}, t), crear('span', { class: 'suave' }, d));
  contenedor.replaceChildren(...[
    crear('div', { class: 'cabecera-vista' }, crear('h2', {}, 'Configuración')),
    base ? crear('p', { class: 'suave', id: 'nota-base' }, 'Plan Base: descuentos, recargos, plantillas editables, reportes, avisos de vencimiento y mora, y más de un usuario de recepción son del Plan Full.') : null,
    crear('div', { class: 'lista-config' },
      link('cfg-negocio', '#/configuracion/negocio', 'Datos del negocio', 'Nombre, zona horaria, prefijo de WhatsApp y días de aviso.'),
      link('cfg-identidad', '#/configuracion/identidad', 'Identidad del gimnasio', 'Logo y color de la app.'),
      link('cfg-planes', '#/configuracion/planes', 'Planes', 'Nombre, días por semana y precio de cada plan.'),
      base ? null : link('cfg-descuentos', '#/configuracion/descuentos', 'Descuentos y paquetes', 'Descuentos de membresía y pago de varios meses adelantados.'),
      base ? null : link('cfg-recargos', '#/configuracion/recargos', 'Recargos por mora', 'Qué porcentaje se suma según los días de atraso.'),
      base ? null : link('cfg-plantillas', '#/configuracion/plantillas', 'Plantillas de aviso', 'El texto de los mensajes de WhatsApp.'),
      link('cfg-equipo', '#/configuracion/equipo', base ? 'Usuario de recepción' : 'Equipo e invitaciones', base ? 'La persona de recepción: código de acceso, desactivar o reactivar.' : 'Quién tiene acceso y códigos para sumar recepción.'),
      link('cfg-medios', '#/configuracion/medios', 'Medios de pago', 'Efectivo, transferencia, tarjetas…'),
      link('cfg-categorias', '#/configuracion/categorias', 'Categorías de gasto', 'Alquiler, servicios, sueldos…'))].filter(Boolean));
}
