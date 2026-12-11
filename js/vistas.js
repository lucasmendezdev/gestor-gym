// vistas.js · qué se muestra en cada sección.
// Cada etapa reemplaza una "vistaPendiente" por la pantalla real.
import { crear } from './comun.js?v=25';
import { vistaInicio } from './vistas/inicio.js?v=25';
import { vistaSocios } from './vistas/socios.js?v=25';
import { vistaAsistencia } from './vistas/asistencia.js?v=25';
import { vistaCobrar } from './vistas/cobrar.js?v=25';
import { vistaCaja } from './vistas/caja.js?v=25';
import { vistaReportes } from './vistas/reportes.js?v=25';
import { vistaAvisos } from './vistas/avisos.js?v=25';
import { vistaConfiguracion } from './vistas/configuracion.js?v=25';
import { vistaRutinas } from './vistas/rutinas.js?v=25';

export function vistaPendiente(etapa, descripcion) {
  return (contenedor) => {
    contenedor.replaceChildren(
      crear('div', { class: 'tarjeta vacia' },
        crear('h2', {}, 'Esta pantalla se construye en la Etapa ' + etapa),
        crear('p', {}, descripcion)),
    );
  };
}

export const VISTAS = {
  inicio: vistaInicio,
  socios: vistaSocios,
  cobrar: vistaCobrar,
  asistencia: vistaAsistencia,
  caja: vistaCaja,
  avisos: vistaAvisos,
  rutinas: vistaRutinas,
  reportes: vistaReportes,
  configuracion: vistaConfiguracion,
};
