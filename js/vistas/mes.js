// =====================================================================
// vistas/mes.js — Pagar: qué se debe este mes y cuándo.
//
// Es la pestaña que contesta "¿qué debo?": el total arriba, los resúmenes de
// tarjeta, los gastos fijos y la puerta a cada tarjeta por dentro. El
// presupuesto se fue a Números y los vencimientos que apremian se ven en Hoy;
// acá está la lista completa.
// =====================================================================
import { h, frag, icono, iconoDe, hoja, aviso, select, deslizable, confirmar } from '../ui.js';
import { state, guardar, borrar } from '../db.js';
import * as F from '../finance.js';
import { plata, cuandoVence, fechaISO, hoyISO, etiquetaCuenta, periodoLargo,
         aNumero as num } from '../formato.js';
import { irA } from '../ruteo.js';
import { formRecurrente } from './formularios.js';
import { seccionTarjetas, montoDelPlastico } from './tarjetas.js';

export function vistaMes(root) {
  const hoy = new Date();
  const p = hoyISO().slice(0, 7);
  const rec = F.recurrentesDelMes(state.recurrings, state.recurring_payments, p, hoy);
  // Los del mes que viene que ya vencen en días. Van aparte y no mezclados
  // con los de arriba: "falta pagar" y "3 de 8 gastos fijos" son de ESTE mes,
  // y sumarles los del que viene daría un número que no es ninguno de los
  // dos. Pero tienen que estar, porque el 29 son los únicos que quedan y Hoy
  // ya los muestra: si acá no estuvieran, "Ver todo" llevaría a una pantalla
  // donde no está lo que se acaba de ver.
  const vienen = F.recurrentesQueVienen(state.recurrings, state.recurring_payments, hoy)
    .filter(({ r }) => !F.debitoEnTarjeta(r, state.accounts));
  const faltan = rec.filter(r => !r.pagado && !r.pausado);
  // Los que se debitan en la tarjeta no se pagan aparte: salen con el resumen,
  // que ya está contado más arriba. Sumarlos sería cobrarlos dos veces.
  const faltanEnCuenta = faltan.filter(r => !F.debitoEnTarjeta(r, state.accounts));
  const tarjetas = resumenesDelMes(hoy);
  // Para "falta pagar" solo cuentan los resúmenes que todavía se deben.
  const esteMes = tarjetas.filter(t => F.periodo(t.vence) === p && !t.pagado);
  const total = faltanEnCuenta.reduce((s, r) => s + r.monto, 0) +
                esteMes.reduce((s, t) => s + t.monto, 0);

  root.append(h('div.flow',
    ...aumentos(),
    subioDeMas(p),
    revisarSuscripcion(hoy),

    (faltan.length || esteMes.length) ? h('div.grp.pad',
      h('div.ghead', { style: { margin: '0' } }, 'Falta pagar'),
      h('div', { class: 'cifra', style: { marginTop: '5px' } }, plata(Math.round(total))),
      h('div.small.mut', { style: { marginTop: '4px' } },
        [esteMes.length ? `${esteMes.length} ${esteMes.length === 1 ? 'resumen' : 'resúmenes'}` : null,
         rec.length ? `${faltanEnCuenta.length} de ${rec.length} gastos fijos` : null]
          .filter(Boolean).join(' · '))) : null,

    // Los resúmenes son casi siempre el número más grande del mes: van
    // primero. Antes esta pantalla solo mostraba los gastos fijos, así que
    // el "Ver todo" de Hoy llevaba a una lista donde faltaba lo principal.
    // La pila, y debajo lo que antes vivía en la pantalla de tarjetas. Eran
    // dos lugares con los mismos números y una puerta en el medio.
    seccionTarjetas(hoy),

    vienen.length ? h('section',
      h('div.ghead', 'Del mes que viene'),
      h('div.grp', vienen.map(({ periodo, r }) => filaRecurrente(r, periodo, hoy)))) : null,

    h('section',
      h('div.ghead', 'Gastos fijos',
        h('button', { onclick: () => formRecurrente() }, 'Agregar')),
      rec.length
        ? h('div',
            h('div.grp', rec.map(r => deslizable(filaRecurrente(r, p, hoy), {
              alEditar: () => formRecurrente(state.recurrings.find(x => x.id === r.id)),
              alBorrar: async () => {
                if (!await confirmar(`¿Borrar "${r.nombre}"? Se van también los pagos anotados.`))
                  return;
                await borrar('recurrings', r.id);
                aviso('Borrado'); irA('/mes');
              }
            }))),
            totalFijos(rec))
        : h('div.vacio', { style: { padding: '32px 24px' } },
            h('div.ic', icono('reloj', 24)),
            h('h3', 'Sin gastos fijos cargados'),
            h('p', 'El colegio, la prepaga, la luz. Cargalos una vez y la app te avisa cada mes.'),
            h('button.btn.sec', { onclick: () => formRecurrente() }, 'Cargar el primero'))),

    h('section',
      h('div.grp',
        // Va acá y no en Números porque es de la familia de "lo que hay que
        // pagar": lo que pasa es que todavía no llegó.
        h('button.li', { onclick: () => irA('/fondos') },
          h('div.av', icono('hucha', 17)),
          h('div.m', h('div.t', 'Fondos y deudas'),
            h('div.s', pieFondos())),
          h('span.chev', icono('chev', 15)))))
    // El presupuesto se fue a Números: es la pantalla de "dónde estoy
    // parado", no de "qué tengo que pagar". Estaba acá y también en Hoy, con
    // pies de fila distintos en cada una.
  ));
}

/** Lo que hay que pagar de cada tarjeta, ordenado por vencimiento. */
function resumenesDelMes(hoy) {
  const out = [];
  for (const t of state.accounts.filter(a => a.tipo === 'credito' && a.activo !== false)) {
    if (!F.tieneCiclo(t)) continue;      // sin cierre, la fecha seria inventada
    // El mismo cálculo que el plástico, y no uno propio: la pila decía lo que
    // dice el banco y esta lista lo que hay cargado, así que la misma tarjeta
    // podía mostrar dos números distintos en la misma pantalla.
    const { aPagar, falta, total: monto, foco: c } = montoDelPlastico(t, hoy);
    if (!monto) continue;
    out.push({ id: t.id, nombre: t.nombre, monto, vence: c.vence, declarado: c.declarado,
               pagado: !aPagar && falta <= 0 && !!F.resumenAPagar(t, hoy) });
  }
  return out.sort((a, b) => a.vence - b.vence);
}

function filaRecurrente(r, periodo, hoy) {
  const vencido = r.vencido;
  const iso = fechaISO(r.vence);
  const auto = F.debitoEnTarjeta(r, state.accounts)
    ? state.accounts.find(a => a.id === r.account_id) : null;
  const apagado = r.pagado || r.pausado;
  return h('button.li', {
    class: `li ${apagado || auto ? '' : vencido ? 'sev sev-neg' : r.diasRestantes <= 3 ? 'sev sev-amb' : ''}`,
    onclick: () => togglePago(r, periodo),
    oncontextmenu: e => { e.preventDefault(); formRecurrente(state.recurrings.find(x => x.id === r.id)); }
  },
    h('div', { class: 'av' + (r.pagado ? ' pos' : vencido ? ' neg' : '') },
      icono(r.pagado ? 'check' : r.pausado ? 'reloj' : iconoDe(r.nombre), 17)),
    h('div.m',
      h('div.t', { style: apagado ? { color: 'var(--tx2)' } : {} }, r.nombre),
      h('div.s', auto && !r.pausado ? `se debita solo en ${auto.nombre} · ${apoyo(r, iso, hoy)}`
                                    : apoyo(r, iso, hoy))),
    // Un mes en pausa no tiene importe: poner el estimado en gris igual lo
    // deja sumando a ojo en una lista donde todo lo demas si se paga.
    r.pausado ? null
      : h('div', { class: 'v' + (r.pagado ? ' mut' : '') }, plata(r.monto, r.moneda),
          // Lo que vale, cuando lo que se paga no es lo que vale.
          !r.pagado && r.saldo ? h('small', `vale ${plata(r.valor, r.moneda)}`) : null));
}

/** El renglon chico: cuando vence, y como viene el saldo arrastrado. */
function apoyo(r, iso, hoy) {
  if (r.pausado) return r.pausa_hasta
    ? `en pausa · vuelve en ${periodoLargo(r.pausa_hasta)}`
    : 'en pausa';
  const s = r.pagado ? r.saldoDespues : r.saldo;
  const arrastre = !s ? null
    : s > 0 ? `${plata(s, r.moneda)} a favor`
            : `debés ${plata(Math.abs(s), r.moneda)}`;
  const base = r.pagado ? `pagaste ${plata(r.monto, r.moneda)}`
                        : cuandoVence(iso, hoy) + (r.variable ? ' · variable' : '');
  return [base, arrastre].filter(Boolean).join(' · ');
}

async function togglePago(r, periodo) {
  if (r.pausado) { formPausa(r, periodo); return; }
  if (r.pagado) {
    // El pago habia creado un gasto: si se desmarca, ese gasto tambien se va.
    // Dejarlo seria un alquiler pagado que sigue descontando de la cuenta.
    if (r.pago?.transaction_id) await borrar('transactions', r.pago.transaction_id);
    await guardar('recurring_payments', { ...r.pago, pagado_at: null, transaction_id: null });
    aviso(`${r.nombre} vuelve a estar pendiente`);
    return;
  }
  formPago(r, periodo);
}

/**
 * Marcar pagado diciendo cuanto se pago de verdad, y de donde salio.
 *
 * Se exporta porque tambien se paga desde Hoy: el gasto fijo que vence se ve
 * ahi, y mandar a otra pantalla para tildarlo es la diferencia entre anotarlo
 * y no anotarlo.
 *
 * El alquiler vale 850 dolares pero se pagan 900 para no romper billetes: lo
 * que vale no cambia, los 50 quedan a favor del mes que viene. Por eso el
 * monto siempre se puede editar, no solo en los gastos marcados como
 * variables.
 *
 * Y marcar pagado tiene que MOVER la plata: antes solo anotaba el pago en la
 * ficha del gasto fijo, asi que el alquiler quedaba pagado pero no aparecia
 * en Gastos ni bajaba el saldo de ninguna cuenta. Ahora crea el gasto y lo
 * deja atado al pago, para poder deshacerlo entero.
 */
export function formPago(r, periodo) {
  const cuentas = state.accounts.filter(a => a.activo !== false);
  const campo = h('input', { type: 'text', inputmode: 'decimal',
                             value: String(r.sugerido || r.valor || ''), 'aria-label': 'Monto pagado' });
  const cFecha = h('input', { type: 'date', value: hoyISO() });
  const cCuenta = select([{ value: '', label: 'No mover ninguna cuenta' },
                          ...cuentas.map(a => ({ value: a.id, label: etiquetaCuenta(a) }))],
                         { value: r.account_id || cuentaPorDefecto(cuentas, r.moneda) });
  const nuevoSaldo = h('div.small.mut', { style: { marginTop: '-10px', lineHeight: '1.45' } });
  const falta = h('div.small', { role: 'alert',
                                 style: { color: 'var(--neg)', marginTop: '6px' } });

  const recalcular = () => {
    const pagado = num(campo.value);
    if (pagado) falta.textContent = '';

    // Un gasto variable no deja saldo. La luz de este mes no es "de mas" ni
    // "de menos" contra la del mes pasado: es lo que salio. Con aumentos
    // todos los meses y una factura que ademas sube o baja con el consumo,
    // decir "te quedan 1.312 a favor" por pagar 39.096 donde el mes pasado
    // fueron 37.784 es inventar un credito que no existe.
    //
    // Lo que si sirve es la comparacion, que es informacion y no una deuda.
    if (r.variable) {
      const dif = r.valor ? Math.round(((pagado - r.valor) / r.valor) * 100) : 0;
      nuevoSaldo.replaceChildren(
        r.valor
          ? `${r.desdeUltimoPago ? 'La última vez' : 'Tenés cargado'} ${plata(r.valor, r.moneda)}.`
          : 'Primera vez que lo pagás.',
        r.valor && pagado && dif
          ? ` Este mes ${dif > 0 ? 'subió' : 'bajó'} ${Math.abs(dif)} %.` : '',
        ' El monto de este mes es el que pongas: no queda nada a favor ni en contra.');
      return;
    }

    const queda = Math.round((r.saldo + pagado - r.valor) * 100) / 100;
    nuevoSaldo.replaceChildren(
      `Vale ${plata(r.valor, r.moneda)}.`,
      r.saldo ? ` Venías con ${plata(Math.abs(r.saldo), r.moneda)} ${r.saldo > 0 ? 'a favor' : 'en contra'}.` : '',
      !queda ? ' Queda saldado.'
        : queda > 0 ? ` Te quedan ${plata(queda, r.moneda)} a favor para el mes que viene.`
                    : ` Quedás debiendo ${plata(Math.abs(queda), r.moneda)}.`);
  };
  // Marcarlo variable desde acá, que es donde se nota.
  //
  // La opción está en la ficha del gasto fijo y dice "El monto cambia cada
  // mes", pero uno se entera de que le hacía falta justo acá, leyendo un
  // saldo a favor que no existe. Mandarlo a otra pantalla a buscarla es
  // perder el pago a medio anotar.
  const marcar = h('button.btn.sec', { style: { marginTop: '10px' }, onclick: async () => {
    const base = state.recurrings.find(x => x.id === r.id);
    if (base) await guardar('recurrings', { ...base, variable: true });
    r.variable = true; r.saldo = 0;
    marcar.hidden = true;
    recalcular();
    aviso('Listo: no vuelve a llevar saldo');
  } }, 'El monto de esto cambia todos los meses');
  marcar.hidden = !!r.variable;

  // La otra respuesta posible a "¿cuánto pagaste?" es "este mes no lo pago",
  // y es acá donde uno se da cuenta: entró a tildarlo y se acordó de que el
  // colegio no va en enero. Mandarlo a la ficha del gasto a buscar una
  // opción termina en lo de siempre —marcarlo pagado en cero—, que deja una
  // deuda del valor entero.
  const pausar = h('button.btn.sec', { style: { marginTop: '10px' }, onclick: () => {
    cerrar();
    formPausa(r, periodo);
  } }, 'Este mes no lo pago');

  campo.addEventListener('input', recalcular);
  recalcular();

  const cerrar = hoja(`¿Cuánto pagaste de ${r.nombre}?`, h('div',
    h('div.f', h('label', 'Monto'), campo),
    falta,
    nuevoSaldo,
    marcar,
    h('div.f', { style: { marginTop: '16px' } }, h('label', 'Cuándo'), cFecha),
    h('div.f', h('label', 'Con qué pagaste'), cCuenta,
      h('div.small.mut', { style: { marginTop: '6px', lineHeight: '1.45' } },
        'Queda como un gasto en esa cuenta: aparece en Gastos y baja el saldo. ',
        'Si pagaste con tarjeta de crédito, entra en el resumen y sale cuando lo pagues.')),
    h('button.btn', { style: { marginTop: '16px' }, onclick: async () => {
      const monto = num(campo.value);
      // Sin monto no se puede anotar nada, pero decirlo SOLO en un aviso que
      // pasa por arriba y se va deja un boton que, visto desde el dedo, no
      // hace nada. Se dice tambien donde se esta mirando, y se queda dicho.
      if (!monto) {
        falta.textContent = r.valor
          ? 'Falta el monto: poné cuánto pagaste.'
          : 'Falta el monto. Este gasto no tiene un valor cargado, así que no ' +
            'hay nada que proponerte: escribí cuánto pagaste.';
        campo.focus();
        aviso('Falta el monto');
        return;
      }

      let tx = r.pago?.transaction_id
        ? state.transactions.find(t => t.id === r.pago.transaction_id) : null;
      if (cCuenta.value) {
        tx = await guardar('transactions', {
          ...(tx || {}),
          fecha: cFecha.value || hoyISO(),
          descripcion: r.nombre, comercio: r.nombre,
          monto, moneda: r.moneda, tipo: 'gasto',
          account_id: cCuenta.value, category_id: r.category_id || null,
          cuotas: 1, fuente: 'manual', origen: 'manual', revisado: true
        });
      } else if (tx) { await borrar('transactions', tx.id); tx = null; }

      await guardar('recurring_payments', {
        ...(r.pago || {}), recurring_id: r.id, periodo, monto,
        transaction_id: tx ? tx.id : null,
        pagado_at: new Date().toISOString() });

      const queda = r.variable ? 0 : Math.round((r.saldo + monto - r.valor) * 100) / 100;
      cerrar();
      aviso(queda ? `${r.nombre} pagado · ${plata(Math.abs(queda), r.moneda)} ${queda > 0 ? 'a favor' : 'en contra'}`
                  : `${r.nombre} pagado`);
    } }, 'Marcar pagado'),
    pausar));
}

/**
 * Pausar un gasto fijo, y hasta cuando.
 *
 * Se elige el mes en que VUELVE y no cuantos meses dura: "vuelve en marzo"
 * es como uno lo sabe, y "tres meses" hay que contarlo con los dedos y se
 * cuenta mal. Y se puede no elegir ninguno, que es el caso honesto de "no
 * se cuando lo retomo": mejor eso que inventar una fecha de vuelta que
 * despues aparece sola pidiendo plata.
 */
export function formPausa(r, periodo) {
  const base = () => state.recurrings.find(x => x.id === r.id);

  if (r.pausado) {
    const cerrar = hoja(`${r.nombre} está en pausa`, h('div',
      h('div.small.mut', { style: { lineHeight: '1.5' } },
        r.pausa_hasta
          ? `No se paga desde ${periodoLargo(r.pausa_desde)} y vuelve solo en ` +
            `${periodoLargo(r.pausa_hasta)}.`
          : `No se paga desde ${periodoLargo(r.pausa_desde)}. No tiene fecha de vuelta.`),
      h('button.btn', { style: { marginTop: '16px' }, onclick: async () => {
        const b = base();
        if (b) await guardar('recurrings', { ...b, pausa_desde: null, pausa_hasta: null });
        cerrar();
        aviso(`${r.nombre} vuelve a estar activo`);
      } }, 'Reanudarlo ahora')));
    return;
  }

  // Los doce meses que vienen, empezando por el siguiente al que se pausa:
  // volver el mismo mes en que no se paga no quiere decir nada.
  const opciones = [];
  let [y, m] = periodo.split('-').map(Number);
  for (let i = 0; i < 12; i++) {
    m++; if (m > 12) { m = 1; y++; }
    const per = `${y}-${String(m).padStart(2, '0')}`;
    opciones.push({ value: per, label: periodoLargo(per) });
  }
  const cVuelve = select([...opciones, { value: '', label: 'No sé cuándo' }],
                         { value: opciones[0].value });

  const cerrar = hoja(`${r.nombre} no se paga en ${periodoLargo(periodo)}`, h('div',
    h('div.f', h('label', 'Vuelve en'), cVuelve),
    h('div.small.mut', { style: { marginTop: '6px', lineHeight: '1.45' } },
      'Los meses del medio no se piden ni se cuentan como deuda, y el historial ',
      'de lo que pagaste queda igual. Vuelve solo, sin que tengas que acordarte.'),
    h('button.btn', { style: { marginTop: '16px' }, onclick: async () => {
      const b = base();
      if (b) await guardar('recurrings',
        { ...b, pausa_desde: periodo, pausa_hasta: cVuelve.value || null });
      cerrar();
      aviso(cVuelve.value
        ? `${r.nombre} vuelve en ${periodoLargo(cVuelve.value)}`
        : `${r.nombre} queda en pausa`);
    } }, 'Pausarlo')));
}

/**
 * "¿Seguís usando esto?", una vez por año y de a una.
 *
 * La app ve que pagás el gimnasio todos los meses; lo que no puede ver es si
 * vas. Adivinarlo por el monto o por la antigüedad sería inventar, y
 * equivocarse diciendo "esto no lo usás" es la clase de cosa que hace
 * desinstalar. Así que pregunta, y se acuerda de la respuesta.
 *
 * De a una: tres preguntas juntas se contestan todas con "después".
 */
function revisarSuscripcion(hoy) {
  const revisadas = state.settings?.suscripciones || {};
  const cual = F.suscripcionesARevisar(state.recurrings, state.recurring_payments,
                                       revisadas, hoy)[0];
  if (!cual) return null;

  const responder = async (sigue) => {
    await guardar('settings', { ...(state.settings || {}),
      suscripciones: { ...revisadas, [cual.recurring.id]: hoyISO() } });
    if (!sigue) {
      // No se borra sola: se abre la ficha para que la baja la decida una
      // persona. Dar de baja algo por una respuesta de un toque es demasiado.
      formRecurrente(state.recurrings.find(x => x.id === cual.recurring.id));
      aviso('Dale de baja acá si ya no la usás');
    } else aviso('Listo, no te pregunto más por un año');
  };

  return h('div.aviso.bra',
    h('div.av.bra', icono('reloj', 17)),
    h('div.txt',
      h('div.tt', `¿Seguís usando ${cual.nombre}?`),
      h('div.ds', `Son ${plata(Math.round(cual.alAno), cual.moneda)} por año. `,
        'Te pregunto una vez al año nomás: si la usás, no te molesto más.'),
      h('div.fila', { style: { marginTop: '12px' } },
        h('button.btn.sec', { onclick: () => responder(false) }, 'Ya no'),
        h('button.btn', { onclick: () => responder(true) }, 'Sí, la uso'))));
}

/** Qué decir del renglón de fondos sin obligar a entrar. */
function pieFondos() {
  const fondos = (state.fondos || []).filter(f => f.activo !== false);
  const d = F.estadoDeudas(state.deudas, 'ARS');
  if (!fondos.length && !d.lista.length) {
    return 'La patente, el seguro, las vacaciones: lo que no cae todos los meses';
  }
  const porMes = fondos.map(f => F.estadoFondo(f))
    .filter(e => e.porMes > 0 && !e.listo)
    .reduce((s, e) => s + e.porMes, 0);
  return [porMes > 0 ? `apartar ${plata(Math.round(porMes))} por mes` : null,
          d.debo > 0 ? `debés ${plata(Math.round(d.debo))}` : null]
    .filter(Boolean).join(' · ') || `${fondos.length} fondos`;
}

/** La primera cuenta de esa moneda que no sea una tarjeta de credito. */
function cuentaPorDefecto(cuentas, moneda = 'ARS') {
  const c = cuentas.find(a => a.tipo !== 'credito' && (a.moneda || 'ARS') === moneda);
  return (c || cuentas[0] || {}).id || '';
}


/**
 * Cuánto suman los gastos fijos del mes, y cuánto de eso ya está pagado.
 *
 * Es el número que uno quiere antes de repartir el resto: la parte del mes
 * que ya está comprometida antes de decidir nada. Los dólares van aparte
 * porque sumarlos a los pesos daría un número que no existe.
 */
function totalFijos(rec) {
  // Un gasto en pausa no cuesta nada este mes. Dejarlo adentro daba un "por
  // mes" que no coincidia ni con el renglon de arriba —que ya no lo cuenta—
  // ni con la lista, donde la fila aparece sin importe.
  const activos = rec.filter(r => !r.pausado);
  const suma = (m, filtro) => activos.filter(r => (r.moneda || 'ARS') === m).filter(filtro)
    .reduce((s, r) => s + Number(r.monto || 0), 0);
  const filas = ['ARS', 'USD'].map(m => {
    const total = suma(m, () => true);
    if (!total) return null;
    const pagado = suma(m, r => r.pagado);
    const enTj = suma(m, r => F.debitoEnTarjeta(r, state.accounts));
    return h('div', { style: { marginTop: '3px' } },
      h('div', { style: { display: 'flex', justifyContent: 'space-between',
                          alignItems: 'baseline', gap: '10px' } },
        h('span.small.mut', `Por mes${m === 'USD' ? ' en dólares' : ''}`),
        h('span', h('b', { class: 'tabnum', style: { fontSize: '15px' } },
          plata(Math.round(total), m)),
          pagado > 0 ? h('span.small.mut', ` · pagaste ${plata(Math.round(pagado), m)}`) : null)),
      // Los que se debitan en la tarjeta salen con el resumen, no aparte: sin
      // decirlo, el total parece plata que hay que tener el día del vencimiento.
      enTj > 0 ? h('div.small.mut', { style: { marginTop: '2px' } },
        `de eso, ${plata(Math.round(enTj), m)} se debitan solos en tarjetas`) : null);
  }).filter(Boolean);
  if (!filas.length) return null;
  return h('div', { style: { padding: '12px 14px 2px' } }, filas);
}

/**
 * El gasto fijo que subió más de lo que subió todo lo demás.
 *
 * En Argentina todo sube todos los meses, así que un aviso por cualquier
 * aumento es un aviso por todo, que es lo mismo que ninguno. Lo que sí es
 * información es que UNO se haya despegado del resto: eso no es la inflación,
 * es casi siempre una promo que se venció, y es lo único que se puede
 * discutir con alguien.
 *
 * La medida sale de tus propios pagos y no de un índice: es la canasta que
 * pagás vos.
 */
function subioDeMas(per) {
  const r = F.aumentosSospechosos(state.recurrings, state.recurring_payments, per, {
    meses: 3, margen: 10,
    referencia: state.settings?.inflacion_ref != null
      ? Number(state.settings.inflacion_ref) : null
  });
  if (!r.casos.length) return null;

  return h('section',
    h('div.ghead', 'Subió más que el resto',
      h('span', { style: { textTransform: 'none', letterSpacing: '0', fontWeight: '500' } },
        `tus fijos subieron ${r.normal} %`)),
    h('div.grp', r.casos.slice(0, 3).map(c => h('button.li', {
      onclick: () => hojaAumento(c, r) },
      h('div.av.amb', icono('sube', 17)),
      h('div.m', h('div.t', c.nombre),
        h('div.s', `${plata(Math.round(c.desde), c.moneda)} → ${plata(Math.round(c.hasta), c.moneda)}`)),
      h('div.v', { style: { color: 'var(--amb)' } }, `+${Math.round(c.subio)} %`,
        h('small', `${plata(Math.round(c.demas), c.moneda)} de más`)),
      h('span.chev', icono('chev', 15))))),
    !r.mediaPropia ? h('div.small.mut', { style: { padding: '10px 4px 0', lineHeight: '1.5' } },
      'Con menos de tres gastos fijos pagados no puedo sacar tu propio ',
      'promedio, así que estoy usando la referencia que pusiste a mano.') : null);
}

const COMO = {
  internet: ['Internet y cable tienen área de retención, y el precio de retención es ' +
             'bastante más bajo que el de lista. El descuento ya existe: está ' +
             'condicionado a que lo pidas.',
             'Pedí la baja por teléfono, no por chat. El chat no puede retenerte; ' +
             'retención sí.'],
  celular: ['Las telefónicas tienen retención igual que el cable, y los planes ' +
            'nuevos suelen salir menos que el que ya tenés.',
            'Preguntá qué plan están dando a los que se dan de alta hoy, y pedí ese.'],
  prepaga: ['Preguntá si hay un plan equivalente más barato: la misma cobertura con ' +
            'otro nombre cambia bastante de precio.',
            'Y si no lo pagás por débito automático, preguntá cuánto baja pagándolo así.'],
  seguro: ['Cotizá en otras dos compañías y llamá con esos números en la mano. Es el ' +
           'rubro donde más rápido se consigue algo.'],
  suscripcion: ['Suele haber plan anual o familiar más barato que el mensual. ' +
                'Y es de las pocas cosas que se pueden cortar sin que pase nada.']
};

/** Qué subió, cuánto de eso es de más, y qué se puede hacer. */
function hojaAumento(c, r) {
  const pasos = COMO[c.queEs] || [
    'Llamá y preguntá por qué subió: a veces hay un cargo agregado que se saca ' +
    'con pedirlo.'
  ];
  return hoja(c.nombre, h('div.flow', { style: { gap: '16px' } },
    h('div.grp.pad',
      h('div.ghead', { style: { margin: '0 0 5px' } }, 'Subió'),
      h('div', { class: 'cifra amb', style: { fontSize: 'var(--t-cifra2)' } },
        `+${Math.round(c.subio)} %`),
      h('div.small.mut', { style: { marginTop: '5px' } },
        `de ${plata(Math.round(c.desde), c.moneda)} a ${plata(Math.round(c.hasta), c.moneda)} ` +
        'en tres meses'),
      h('div.small.mut', { style: { marginTop: '13px', paddingTop: '13px',
                                    borderTop: '1px solid var(--line)', lineHeight: '1.5' } },
        'En el mismo período, el resto de tus gastos fijos subió ',
        h('b', { style: { color: 'var(--tx)' } }, `${r.normal} %`),
        `. Con ese aumento estarías pagando ${plata(Math.round(c.deberia), c.moneda)}: `,
        h('b', { style: { color: 'var(--amb)' } }, `${plata(Math.round(c.demas), c.moneda)} de más`),
        ' por mes, ',
        h('b', { style: { color: 'var(--amb)' } }, plata(Math.round(c.demas * 12), c.moneda)),
        ' en un año.')),

    h('div',
      h('div.ghead', 'Qué se puede hacer'),
      h('div.grp', pasos.map(t => h('div.li',
        h('div.av.bra', icono('celular', 15)),
        h('div.m', h('div.s', { style: { whiteSpace: 'normal', lineHeight: '1.45',
                                         color: 'var(--tx)', fontSize: '14px' } }, t)))))),

    h('div.small.mut', { style: { lineHeight: '1.5' } },
      'Esto sale de lo que pagaste vos, no de un índice: por eso la comparación ',
      'es contra tu propia canasta y no contra la inflación del país. Si el mes ',
      'que viene lo bajás, se va a ver acá.')));
}

/**
 * Los aumentos que la app leyó del correo, esperando tu visto bueno.
 *
 * No se aplican solos a propósito: un monto de gasto fijo mal cambiado se
 * arrastra todos los meses y es de los errores más difíciles de notar.
 */
function aumentos() {
  return (state.notificaciones || [])
    .filter(n => n.tipo === 'aumento' && !n.leida && n.datos?.monto)
    .map(n => {
      const r = state.recurrings.find(x => x.id === n.ref_id);
      if (!r) return null;
      const nuevo = Number(n.datos.monto);
      const antes = Number(n.datos.anterior ?? r.monto_estimado) || 0;
      const subio = antes ? Math.round(((nuevo - antes) / antes) * 100) : 0;

      return h('div.aviso.amb',
        h('div.av.amb', icono('sube', 17)),
        h('div.txt',
          h('div.tt', `${r.nombre} aumentó`),
          h('div.ds',
            `Un correo dice ${plata(nuevo, r.moneda)}`,
            n.datos.desde ? ` desde ${n.datos.desde}` : '', '. ',
            `Tenés cargado ${plata(antes, r.moneda)}`,
            subio ? ` · ${subio > 0 ? '+' : ''}${subio} %` : '', '.'),
          n.datos.asunto ? h('div.small.mut', { style: { marginTop: '6px' } },
            '“', String(n.datos.asunto).slice(0, 80), '”') : null,
          h('div.fila', { style: { marginTop: '12px' } },
            h('button.btn.sec', { onclick: async () => {
              await guardar('notificaciones', { ...n, leida: true });
              aviso('Listo, no lo vuelvo a proponer');
            } }, 'Dejalo como está'),
            h('button.btn', { onclick: async () => {
              await guardar('recurrings', { ...r, monto_estimado: nuevo });
              await guardar('notificaciones', { ...n, leida: true });
              aviso(`${r.nombre} actualizado`);
            } }, 'Actualizar'))));
    })
    .filter(Boolean);
}
