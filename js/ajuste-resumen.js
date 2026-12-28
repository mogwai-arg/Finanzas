// =====================================================================
// ajuste-resumen.js — lo que el resumen dice y no está cargado, como gasto.
//
// Cargar el número del banco a mano se hace por una razón: no hubo tiempo de
// cargar el resumen compra por compra. Pero entonces ese número ES el gasto,
// y la app mostraba menos. "El gasto con las tarjetas este mes es $ 647.106"
// con $ 883.526 anotados que faltaban era una pantalla que mentía, y una
// pantalla que miente es peor que no tenerla: se entra a mirarla para decidir.
//
// Antes esto se avisaba al pie y nada más, con el argumento de que un resumen
// es un total de un período y no se puede repartir por día. El argumento es
// cierto y la conclusión estaba mal: de las dos cosas que no se saben —cuánto
// se gastó y qué día— la que importa es cuánto. El día se puede acotar: lo
// que trajo un resumen se compró, como muy tarde, el día que ese resumen
// cerró. Esa es la fecha que lleva.
//
// Lo que entra es UN gasto por tarjeta, período y moneda, puesto por la app y
// marcado como tal:
//
//   · Se recalcula solo. Al anotar el número del banco y al terminar de
//     importar un resumen. Cuando el resumen entra de verdad, lo cargado
//     sube, el agujero se achica y el ajuste se achica con él —o desaparece—.
//     Eso es lo que hace que cargar el PDF después no duplique nada.
//   · No cuenta como cargado para medirse a sí mismo: si contara, taparía el
//     agujero que mide y el cálculo oscilaría. Por eso `faltaCargarDeResumenes`
//     los excluye.
//   · Es un gasto común en todo lo demás: suma en el mes, en el gasto con
//     tarjetas, en las estadísticas y en lo que hay que pagar.
//
// No se borra a mano: lo que lo manda es el número del banco. Sacá o corregí
// ese número y el ajuste se va o cambia con él.
// =====================================================================
import { state, guardar, borrar } from './db.js';
import * as F from './finance.js';
import { periodoLargo } from './formato.js';

const clave = (tarjetaId, per, moneda) => `ajuste:${tarjetaId}:${per}:${moneda}`;

const titulo = (tarjeta, per) =>
  `Consumos sin detallar · resumen de ${periodoLargo(per)}`;

/** Los ajustes que la app puso, por su clave. */
function existentes() {
  const mapa = new Map();
  for (const tx of state.transactions || [])
    if (F.esAjusteDeResumen(tx) && tx.externo_id) mapa.set(tx.externo_id, tx);
  return mapa;
}

/**
 * Deja los ajustes como tienen que estar: crea los que faltan, corrige los
 * que cambiaron de importe y borra los que ya no hacen falta.
 *
 * Devuelve cuántos tocó, para poder decirlo.
 */
export async function sincronizarAjustes(ref = new Date()) {
  const tarjetas = (state.accounts || []).filter(a => a.tipo === 'credito' && a.activo !== false);
  if (!tarjetas.length) return { puestos: 0, sacados: 0 };

  const declarados = state.settings?.saldos_tarjeta;
  const quedan = new Map();
  for (const moneda of ['ARS', 'USD'])
    for (const c of F.faltaCargarDeResumenes(state.transactions, tarjetas,
                                             declarados, ref, moneda).casos)
      quedan.set(clave(c.id, c.periodo, c.moneda), c);

  const hay = existentes();
  let puestos = 0, sacados = 0;

  for (const [k, c] of quedan) {
    const previo = hay.get(k);
    // Un centavo de diferencia no justifica reescribir la fila y volver a
    // sincronizar: el redondeo de la app y el del banco no son el mismo.
    const igual = previo && Math.abs(Number(previo.monto) - c.falta) < 0.01 &&
                  previo.fecha === c.fecha;
    if (igual) continue;
    const tarjeta = tarjetas.find(t => t.id === c.id);
    await guardar('transactions', {
      ...(previo || {}),
      externo_id: k, fuente: 'ajuste', origen: 'manual', revisado: true,
      account_id: c.id, tipo: 'gasto', cuotas: 1,
      moneda: c.moneda, monto: c.falta, fecha: c.fecha,
      descripcion: titulo(tarjeta, c.periodo), comercio: titulo(tarjeta, c.periodo)
    });
    puestos++;
  }

  for (const [k, tx] of hay) {
    if (quedan.has(k)) continue;
    await borrar('transactions', tx.id);
    sacados++;
  }
  return { puestos, sacados };
}
