-- =====================================================================
-- PARTE 24 — un gasto fijo que algunos meses no va
--
-- El colegio no se paga en enero ni en febrero, y en marzo vuelve. Hasta
-- ahora habia dos salidas y las dos eran malas:
--
--   · Darlo de baja y volver a crearlo en marzo. Se pierde todo el
--     historial de pagos, y con el la comparacion de aumentos, que es
--     justo lo que uno quiere mirar cuando vuelve.
--   · Marcarlo pagado en cero. El saldo arrastrado queda en contra por el
--     valor entero del mes: la app pasa a decir que se debe una cuota de
--     colegio que nadie debe. Eso es inventar una deuda.
--
-- La pausa es un RANGO de periodos y no un "pausado si/no", porque el
-- pasado no se toca: en noviembre el colegio se pago, y una pausa puesta en
-- diciembre no puede hacer que noviembre parezca un mes en que no iba.
--
--   pausa_desde = '2026-12'  ·  pausa_hasta = '2027-03'
--   -> diciembre, enero y febrero no van. En marzo vuelve solo.
--
-- `pausa_hasta` nulo es una pausa sin fecha de vuelta: el caso de "no se
-- cuando lo retomo". No es lo mismo que darlo de baja —sigue estando y
-- sigue teniendo su historia— y vuelve con un toque.
--
-- Nulas en todo lo que ya existe, que es "nunca estuvo en pausa".
-- =====================================================================
alter table public.recurrings add column if not exists pausa_desde text;
alter table public.recurrings add column if not exists pausa_hasta text;

comment on column public.recurrings.pausa_desde is
  'Periodo YYYY-MM desde el que este gasto fijo no va. Nulo = nunca estuvo en pausa.';
comment on column public.recurrings.pausa_hasta is
  'Periodo YYYY-MM en el que vuelve, sin incluir los anteriores. Nulo con pausa_desde puesto = pausa sin fecha de vuelta.';
