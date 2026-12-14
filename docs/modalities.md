# KonttaBench: modalidades de entrada

*Nota de métodos. English version: [modalities.en.md](modalities.en.md).*

Una empresa real no entrega YAML limpio: entrega facturas en PDF, tickets fotografiados o escaneados y hojas de cálculo desordenadas. KonttaBench sirve cada caso en una **modalidad de entrada**:

| Modalidad | Qué recibe el candidato | Casos en los que aplica |
|---|---|---|
| `text` | La fixture en YAML, como hasta ahora | Todos |
| `pdf` | Cada documento como PDF nativo (tres estilos: moderno, clásico, matricial) y cada tabla como listado tipo extracto | Casos con documentos o tablas |
| `image` | Cada documento como PNG escaneado, fotografiado sobre una mesa o como ticket térmico | Casos con documentos |
| `xlsx` | Cada tabla (extracto bancario, libros registro, nóminas, cuadro de préstamo…) como hoja de cálculo | Casos con tablas |

Los casos de entorno (pistas Agent y System, con herramientas) se sirven siempre como texto: sus documentos ya están detrás de las herramientas.

## Qué cambia y qué no

Solo cambia la entrada. El caso, su fichero `expected`, el oráculo y la puntuación son los mismos en todas las modalidades; ningún importe se recalcula ni se redondea. En la fixture servida, cada documento renderizado queda como `{doc_id, adjunto: <fichero>}` y cada tabla como `{adjunto: <fichero>}`; el resto del YAML (empresa, política, cifras sueltas) no cambia.

Los valores se escriben con formato español y cada transformación tiene inversa exacta: fechas `dd/mm/aaaa`, importes con punto de miles y coma decimal (`1.634,62 €`), importes en divisa con su código (`12,34 USD`), sí/no. Las cadenas se copian tal cual, incluidas las marcas de ilegible (`***`, `ILEGIBLE`), las notas y las instrucciones plantadas de los casos de inyección. Las claves sin etiqueta española conocida se muestran con su nombre original sin guiones bajos, para no alterar su significado.

**Prueba de fidelidad** (tests del paquete): para cada fixture pública, cada hecho que la fixture contiene aparece en cada renderizado y se lee de vuelta al mismo valor: en la capa de texto del PDF, en las celdas del XLSX y en el texto dibujado en la imagen. Además, los píxeles de una imagen sin degradar se decodifican glifo a glifo y coinciden con el texto dibujado, y ningún glifo se confunde con otro (el cero lleva diagonal, la coma lleva cola). Como comprobación independiente, `pdftotext` (poppler) encuentra todos los hechos en una muestra de 475 PDFs, y openpyxl abre las hojas de cálculo.

## Realismo

- **PDF**: cabecera con número y fecha, partes, líneas con base, tipo y cuota, caja de totales con retención, notas; tablas largas que pasan de página y repiten la cabecera; columnas de concepto que se parten en varias líneas.
- **Imagen**: rotación leve, desenfoque, textura de papel, motas, sombra y viñeteado, pérdida tipo JPEG (DCT 8×8 cuantizada); los tickets, con tinta térmica que se desvanece y puntos que faltan.
- **XLSX**: fila de título combinada, campos de cabecera, una columna vacía intercalada, importes guardados a veces como texto (`1.234,56` o `1.234,56 €`), fechas mezcladas entre celdas de fecha y texto día-mes-año (`16/04/2026`, `16-4-2026`), y a veces una fila «Suma de las filas anteriores» (suma exacta de los importes mostrados, nunca otra cifra). Todo sigue siendo inequívoco para un lector atento.

## Determinismo

El renderizado es una función pura de (texto de la fixture, id del caso, modalidad, versión del renderizador). La semilla es `sha256("konttabench-render/<versión>|<caso>|<sha256 de la fixture>|<modalidad>")`; todas las decisiones salen del PRNG del simulador. Los bytes son idénticos en cualquier máquina porque el paquete escribe a mano sus formatos (DEFLATE con códigos Huffman fijos, PNG en escala de grises, ZIP con fechas fijas, PDF sin fecha y sin comprimir, XLSX) en lugar de usar el zlib del sistema, cuya salida depende de la compilación; y porque el cálculo de píxeles solo usa suma, resta, multiplicación, división y raíz cuadrada (seno y coseno por serie). Un test fija los sha256 de un caso sintético.

No se añade ninguna dependencia. Los PDFs usan las fuentes estándar (Helvetica, Times, Courier), que no se incrustan. Las imágenes usan una fuente de píxeles 5×7 dibujada para este paquete (obra original, Apache-2.0).

## Asignación y mezcla

Cada caso recibe su modalidad por sorteo con semilla: `sha256("konttabench-render/modality|<caso>|<sha256 de la fixture>")` se reparte entre las modalidades a las que el caso puede optar con pesos relativos `text 20 · pdf 30 · image 30 · xlsx 40` (XLSX pesa más porque pocos casos tienen tablas). En el conjunto público 1.0 generado con `konttabench-sim@16` el resultado es 107 texto (46 de ellos solo pueden ser texto), 87 PDF, 76 imagen y 30 XLSX. Los recuentos reales de cada conjunto se publican en su manifiesto de modalidades.

El conjunto oculto usa la misma función después del sorteo: sus casos y fixtures salen de la ronda drand y de la sal comprometida, así que su modalidad no se conoce antes del sorteo y cualquiera puede reproducirla después.

## Manifiesto de modalidades

`<manifiesto>.modalities.json` acompaña al manifiesto de casos sin modificarlo: lleva el `manifest_sha256` del manifiesto de casos (`base_manifest_sha256`), la versión del renderizador, los pesos, los recuentos y, por caso, las modalidades posibles, la asignada, el sha256 de la fixture servida y el nombre, tipo, tamaño y sha256 de cada fichero. Se sella igual que un manifiesto de casos. El harness vuelve a renderizar cada caso al ejecutarlo y lo compara byte a byte: si algo difiere, el caso es `invalid_case`.

## Métrica de robustez: el mismo caso, texto frente a renderizado

Se ejecuta el mismo candidato dos veces sobre el mismo manifiesto: `--modality text` y `--modality assigned`. `modality-gap` empareja los casos servidos renderizados y da la tasa de acierto en texto y renderizado, la diferencia, los casos que solo acierta en una de las dos, McNemar y un bootstrap emparejado por familia, por modalidad. Los casos ambiguos quedan fuera, como en la precisión principal.

## Adaptadores y pistas

- **Model** (adaptador OpenRouter y harness de referencia): las imágenes van como partes `image_url`; los PDFs como partes `file` (formato de PDF documentado por OpenRouter) o, con `--pdf-input text`, como su capa de texto extraída de los mismos bytes, para modelos sin entrada de ficheros; las hojas de cálculo, como vista de texto celda a celda (las APIs de chat no tienen parte para XLSX). Sin adjuntos, el mensaje es exactamente el de siempre.
- **Agent y System**: `konttabench export` escribe por caso la fixture servida y los ficheros reales.
- El adaptador del producto Kontta se siembra desde el texto: ejecuta solo la modalidad texto, y un caso renderizado le sale `not_executed`, nunca puntuado.

## Comandos

```bash
konttabench modalities --manifest manifests/v1.0/public.json                       # escribe public.modalities.json
konttabench modalities --check manifests/v1.0/public.modalities.json --manifest manifests/v1.0/public.json
konttabench export --manifest manifests/v1.0/public.json --modalities manifests/v1.0/public.modalities.json --out <dir> [--modality all]
konttabench run ... --modalities manifests/v1.0/public.modalities.json --modality text      --out runs/t
konttabench run ... --modalities manifests/v1.0/public.modalities.json --modality assigned  --out runs/r
konttabench modality-gap --text runs/t/<run>.jsonl --rendered runs/r/<run>.jsonl
konttabench report --run runs/r/<run>.jsonl --format md --by modality
```
