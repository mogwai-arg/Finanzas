-- =====================================================================
-- PARTE 25 — la tarjeta cuyos dolares se pagan con dolares
--
-- Sobre los consumos en dolares el banco cobra una percepcion del 30% a
-- cuenta de Ganancias (DB.RG 5617). Si el resumen en dolares se paga con
-- dolares de la cuenta, esa percepcion NO se paga: el banco la reversa
-- contra el pago, y la devolucion (DEV.IMP. RG 5617) aparece en el resumen
-- siguiente.
--
-- En el resumen de la Visa de diciembre de 2026 eso son $587.568,89 sobre
-- un total de $1.200.170,16. Importarla como un gasto mas dejaba a la app
-- diciendo que faltaba pagar medio millon que nadie iba a pagar, y contando
-- como gasto del mes un impuesto que no existe. El mes siguiente la
-- devolucion lo corregia, asi que los dos meses quedaban mal: uno de mas y
-- otro de menos.
--
-- Con esto prendido, al importar el resumen no entran ni la percepcion ni
-- su devolucion: son dos renglones que se anulan entre si y ninguno de los
-- dos es plata que se mueve.
--
-- Es por tarjeta porque es una decision por tarjeta: la Visa tiene consumos
-- en dolares y se paga asi, y otra puede no tenerlos o pagarse en pesos.
--
-- Nula en todo lo que ya existe, que es el comportamiento de antes.
-- =====================================================================
alter table public.accounts add column if not exists dolares_con_dolares boolean;

comment on column public.accounts.dolares_con_dolares is
  'Si el resumen en dolares de esta tarjeta se paga con dolares de la cuenta. Con esto en true, al importar no entran la percepcion RG 5617 ni su devolucion, porque se anulan. Nulo = no, como siempre.';
