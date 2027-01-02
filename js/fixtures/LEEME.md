# Fixtures

Datos reales anonimizados a mano, para probar contra lo que de verdad manda
cada uno en vez de contra un ejemplo inventado.

| Archivo | Qué es |
|---|---|
| `resumen-visa.txt` | Resumen de tarjeta de Galicia, texto extraído del PDF |
| `resumen-mastercard.txt` | Idem, la otra tarjeta |
| `resumen-visa-dolares.txt` | El Visa de diciembre de 2026: la mitad de los consumos en dólares, una compra cobrada y anulada el mismo día, una devolución en dólares y la percepción del 30 % a cuenta de Ganancias. Es el que destapó que una fila partida por el extractor hacía entrar un consumo en dólares como pesos |
| `resumen-visa-puntos.txt` | El Visa de 2026: fechas con puntos, comprobante adelante, menos atras y el ciclo en seis casillas con etiqueta. Es otro formato del MISMO banco |
| `pegado-app.txt` | La lista de movimientos copiada de la app del banco: en vertical, con el comercio cortado en dos renglones y un bloque donde los importes vienen salteados |
| `clash-combustibles.html` | La página de promos de combustibles de `promos.clash.com.ar`, guardada tal cual |

`clash-combustibles.html` es la copia que sirve el sitio, con las rutas a las
imágenes reemplazadas. No tiene datos de nadie: son promociones públicas.
Está acá porque el lector de promos se prueba contra ella, y sin un ejemplo
real un lector de HTML ajeno es una adivinanza.
