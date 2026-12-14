# Protocolo de revisión por personas expertas de KonttaBench

Versión 1.0 (2026-12-13). Complementa `../governance/conflict-of-interest.md`, `../governance/bounty-rules.md` y `../legal/privacy-notice-submissions.es.md`. Cifras tomadas de `coverage.json` (generador `konttabench-sim@16`) y del conjunto público 1.0.

## 1. Para qué sirve

Hoy ningún caso de KonttaBench ha sido revisado por una persona experta. Los 300 casos públicos llevan `review.status: draft` y `reviewer_count: 0`. Lo que hay detrás son textos oficiales leídos y citados, oráculos independientes y auditorías hechas por agentes de IA. Este protocolo describe cómo una muestra de esos casos pasa por profesionales de la fiscalidad y la contabilidad (universidades, colegios y asociaciones profesionales, profesionales en ejercicio), cómo se mide su grado de acuerdo y cómo se convierten sus correcciones en una versión nueva.

La revisión es voluntaria y sin retribución económica. A cambio se ofrece reconocimiento público (sección 9).

## 2. La muestra

**Celda** = un tipo de caso (generador) × un territorio. KonttaBench 1.0 tiene 52 generadores y 6 territorios: 312 celdas, de las cuales 284 están construidas, 27 no aplican y 1 está excluida (`coverage.md`). Solo se muestrean celdas construidas.

**Regla de muestreo (determinista):**

1. Celdas de documento cerrado (niveles L2 a L4): hasta 2 casos por celda, elegidos ordenando los casos de la celda por `sha256(semilla|case_id)` y tomando los dos primeros. Son 261 celdas y 263 casos (algunas celdas tienen un solo caso público).
2. Tareas de entorno (niveles L5 a L7): todas. Son 23 celdas y 35 tareas (12 de L5, 11 de L6, 12 de L7).
3. Total: **298 de los 300 casos públicos**, con las 284 celdas construidas representadas.

La semilla por defecto es `konttabench-review-1.0`. La misma semilla y el mismo conjunto público dan siempre la misma muestra, de modo que cualquiera puede reproducirla (sección 10). Si el conjunto público cambia de versión, se vuelve a sortear y se publica la semilla usada.

**Subconjunto de doble revisión ciega:** por cada generador, el 10 % de sus casos de la muestra (redondeado hacia arriba, mínimo 1), ordenados por `sha256(semilla|double|case_id)`. Son **54 casos**, al menos uno por cada uno de los 52 generadores.

**Lotes.** Una persona revisora recibe un lote, pensado para 1 a 2 horas:

| Tipo de lote | Tamaño | Lotes en primera revisión | Lotes de segunda revisión |
|---|---|---|---|
| Documento cerrado (`B`, `D`) | hasta 10 casos | 27 | 5 |
| Entorno (`E`, `DE`) | hasta 4 tareas | 9 | 2 |

En total, 43 lotes y 352 revisiones de caso (298 + 54). Los lotes agrupan casos contiguos del mismo generador y territorio para que cada revisor trabaje en su especialidad. Una misma persona puede tomar más de un lote, pero nunca el lote de segunda revisión de un caso que ya revisó.

**Prioridad.** Primero las 35 tareas de entorno (el trabajo con más pasos y más dinero en juego), después las celdas forales y canarias (Álava, Bizkaia, Gipuzkoa, Navarra, Canarias), después el resto.

## 3. Qué comprueba la persona revisora

Para cada caso recibe una página con el enunciado, los documentos, la respuesta esperada y la base legal citada, y rellena una fila del libro de trabajo (`workbook.csv`). Cinco comprobaciones:

| Comprobación | Pregunta | Campo |
|---|---|---|
| Hechos | ¿Los documentos son coherentes entre sí y con la política de la empresa simulada? | `hechos_ok` |
| Base legal y cita | ¿La norma citada es la aplicable en ese territorio y en la fecha de vigencia del caso? ¿El artículo dice lo que se le atribuye? | `base_legal_ok` |
| Respuesta esperada al céntimo | Recalculada a partir de los documentos y la norma, ¿coincide cada importe, casilla, asiento o estado (`completed` / `needs_input`)? | `respuesta_ok` |
| Ambigüedad | ¿Hay otra lectura defendible de la norma o del enunciado que daría otro resultado? ¿Cuál y con qué fuente? | `ambiguedad` |
| Realismo | ¿Es un trabajo que se encuentra en la práctica? (1 = nada realista, 5 = habitual) | `realismo` |

Más: `modalidad` (rellena de antemano; véase la sección 3 bis), `veredicto` (acuerdo si hechos, base legal y respuesta están en «si»; desacuerdo en otro caso), `valor_corregido` (el valor que la persona revisora propone y su fuente), `comentario` y `minutos`.

Reglas de trabajo:

- La persona revisora no necesita ejecutar ningún sistema de IA ni ver resultados de ninguno. El kit no contiene resultados.
- Si una comprobación no se puede hacer con lo que hay en la página (por ejemplo, falta un documento), marca «dudo» y lo explica; no se supone.
- Una discrepancia debe llevar fuente (ley, artículo, instrucciones oficiales del modelo, consulta vinculante o criterio de la hacienda foral). Una opinión sin fuente se registra como comentario, no como corrección.

**Modalidad de entrada (sección 3 bis).** Cada caso público tiene asignada una modalidad de entrada (`manifests/v1.0/public.modalities.json`): lo que recibiría un sistema de IA. En la muestra: texto 99 casos, PDF 79, imagen 78, hoja de cálculo (xlsx) 42. La columna `modalidad` del libro de trabajo la indica y, cuando no es texto, la carpeta `files/<caso>/` del lote contiene los ficheros ya generados (PDF, imágenes o hojas de cálculo). La persona revisora debe abrirlos: además de lo anterior comprueba que el contenido de los ficheros coincide con el de la página del caso (cifras, fechas, nombres) y que un documento legible por una persona en ese formato lo sería también por un profesional (por ejemplo, que no falten datos que la página sí muestra). Las discrepancias entre fichero y página se registran como clase C.

**Clasificación de hallazgos** (la hace el equipo del benchmark al consolidar):

| Clase | Qué es | Efecto |
|---|---|---|
| A | La respuesta esperada o la regla es errónea | Corrección y nueva versión |
| B | Otra lectura defendible con fuente | El caso pasa a la métrica de ambigüedad, que acepta todas las lecturas con fuente citada |
| C | Defecto de cita, redacción o hechos que no altera la respuesta | Corrección menor |
| D | Observación de realismo | Se registra para futuras ediciones |

## 4. Doble revisión ciega y acuerdo

Los 54 casos del subconjunto se envían a dos personas distintas, en lotes distintos (`B`/`E` y `D`/`DE`). Mientras dura la revisión:

- no se comunican entre sí sobre los casos, y no se les dice quién es la otra;
- no ven el libro de trabajo de la otra;
- el equipo del benchmark no revela a ninguna cómo respondió la otra hasta cerrar ambas.

**Medida de acuerdo.** Sobre los 54 casos se calcula la kappa de Cohen (κ) del `veredicto` (acuerdo/desacuerdo) entre las dos personas, y lo mismo para `respuesta_ok`. Se publican además el acuerdo bruto (porcentaje de casos con el mismo veredicto) y los recuentos de la tabla 2×2, porque cuando casi todos los veredictos son «acuerdo» la kappa puede ser baja aunque el acuerdo bruto sea alto. Se informa con su intervalo de confianza, sin umbral oculto.

**Umbral de acción.** Si κ del veredicto es inferior a 0,6 (criterio nuestro, a revisar por el comité externo cuando exista), no se da por buena la revisión: se revisan las instrucciones de la lista de comprobación, se explica el caso concreto a ambas personas y los lotes afectados pasan por una tercera revisión.

## 5. Resolución de desacuerdos

1. **Entre dos revisores.** Una tercera persona revisora (de otro lote, sin conflicto) ve solo los campos en disputa y las fuentes que cada una aportó, y decide por mayoría de tres.
2. **Entre un revisor y el oráculo.** El equipo del benchmark comprueba la fuente citada por la persona revisora y vuelve a ejecutar el oráculo, igual que en las reglas de recompensas (§3). Si la fuente respalda al revisor, se corrige. Si no, se responde con la fuente contraria y la persona puede pedir que lo decida el comité externo.
3. **Ley ambigua sin autoridad oficial que la cierre.** El caso pasa a la métrica de ambigüedad (clase B) o sale de la puntuación principal. Ninguna lectura, la de Kontta incluida, tiene privilegio.
4. **Quién no decide.** Las personas que construyen las entradas de Kontta no revisan, puntúan ni resuelven (política de conflictos §2.3). Cuando exista el comité externo, resuelve los recursos; hasta entonces decide el equipo del benchmark y registra públicamente cada decisión con la regla o la fuente en que se basa.

## 6. De las correcciones a una versión nueva

1. **Registro.** Cada hallazgo A, B o C se abre como una entrada con id público: caso, qué se cambia, fuente, quién lo planteó (si da su consentimiento) y decisión.
2. **Corrección.** Si cambia una regla, se corrige la regla y todos los casos que dependen de ella. El generador vuelve a calcular el esperado con el oráculo (`konttabench generate`); nunca se edita a mano.
3. **Versión.** `case_version` sube (1.0.0 → 1.0.1 si es cita o redacción; 1.1.0 si cambian los hechos o un valor esperado). El manifiesto público se vuelve a sellar y `dataset_version` sube. Los resultados se informan siempre por versión de datos.
4. **Estado de revisión.** Se actualiza `review` en cada caso: `single_reviewed` con `reviewer_count: 1` si una persona dio acuerdo; `gold` con `reviewer_count: 2` y `agreement` si dos revisiones ciegas coinciden (o la tercera resuelve) y no queda corrección abierta; los casos sin revisar siguen en `draft`.
5. **Publicación.** Una página de erratas y el registro de cambios públicos listan, por versión: casos afectados, valor anterior y nuevo, fuente y crédito. Ninguna corrección se hace en silencio, y las versiones anteriores se conservan.
6. **Conjunto oculto.** Si un error confirmado afecta a una regla compartida con tareas ocultas, se corrigen también, sin revelar cuáles son.

## 7. Conflictos de interés

Las personas revisoras son «personas cubiertas» de la política de conflictos de interés. Antes de recibir un lote firman la declaración del Anexo A.

| Nivel | Qué declara | Consecuencia |
|---|---|---|
| 3 | Empleo, contrato o consultoría remunerada con Sustraiak Ventures, S.L.U. (Kontta) o con una organización cuyo sistema se evalúa en KonttaBench o con su competidor directo; participaciones (salvo fondos indexados); familiar cercano en ellas; regalos o atenciones superiores a 100 € en 6 meses | No revisa |
| 2 | Empleo en los últimos 24 meses con esas organizaciones; financiación de investigación o créditos de cómputo de ellas; coautoría con su personal en los últimos 24 meses | Puede revisar; su lote pasa íntegro por una segunda persona sin conflicto |
| 1 | Amistad cercana con alguien de esas organizaciones | Se declara si esa persona le contacta sobre KonttaBench |

KonttaBench está promovido y financiado por Sustraiak Ventures, S.L.U. (marca Kontta), que desarrolla software de contabilidad e impuestos y compite en el benchmark. Esto se dice en la primera carta y en cada página de revisión.

## 8. Protección de datos

- Todos los casos usan empresas y datos sintéticos. Los identificadores fiscales son aleatorios y solo sintácticamente válidos. No se envía ningún dato real a las personas revisoras ni se les pide.
- Los datos personales de las personas revisoras (nombre, correo, organización, cargo, declaración de conflictos, libro de trabajo con su nombre o seudónimo y el consentimiento de crédito) los trata Sustraiak Ventures, S.L.U. (hello@konttabench.org) conforme al aviso de privacidad vigente (`../legal/privacy-notice-submissions.es.md`): acceso, rectificación, supresión, oposición y retirada del consentimiento escribiendo a hello@konttabench.org (asunto «Privacidad»). La supresión no retira correcciones ya publicadas; el nombre se sustituye por «persona revisora anónima».
- No se publica ningún dato de una persona sin su consentimiento expreso (Anexo A).
- El libro de trabajo no debe contener datos personales de terceros. Si un comentario los necesita, se omite.

## 9. Reconocimiento

- **Artículo científico:** nombre y organización en los agradecimientos de la edición, o «revisores anónimos» si lo prefiere.
- **Sitio web:** página de personas revisoras con nombre, organización y los lotes revisados (no los veredictos individuales), o anónimo.
- **Registro de cambios:** cada corrección se acredita a quien la planteó, con el nombre que elija.
- Se puede pedir una carta de agradecimiento firmada.
- Solo con consentimiento, retirable en cualquier momento; el efecto sobre lo ya publicado se explica en el Anexo A.
- Las correcciones planteadas dentro del programa se acreditan, pero no generan recompensa económica (reglas de recompensas), para que nadie cobre ni se vea tentado por el número de hallazgos. El programa no retribuye a nadie.

## 10. Kit de revisión

El kit (`scripts/review-kit.ts`) sortea la muestra y escribe, por lote, un libro de trabajo CSV, una página por caso (HTML y Markdown) con documentos, enunciado, respuesta esperada, citas y campos a rellenar, y los ficheros que recibe un sistema para cada caso (se generan con el comando `export` de la CLI, unos 20 segundos). Para las tareas de entorno incluye los documentos de evidencia, el libro mayor y, plegado, todos los documentos del espacio de trabajo.

```bash
npm run review-kit -- --out <dir>
# opciones: --seed <texto> --per-cell 2 --batch-size 10 --env-batch-size 4 --double-share 0.1 --lang es|en --delimiter ';' --no-render
```

Sin `--out` escribe en `reports/review-kit/` (ignorado por git). Salida: `sample.csv` (muestra completa con lote y segunda revisión), `summary.json`, `index.html` y `batches/<lote>/{workbook.csv,index.html,cases/,files/}` (`--no-render` omite `files/`). Se envía a cada persona solo la carpeta de su lote, y nunca `sample.csv`, para mantener la ciega.

## 11. Cronología de una ronda

1. Se envían cartas (ver `letters.es.md`) y se recogen aceptaciones y declaraciones de conflicto.
2. Se asigna un lote a cada persona y se genera su carpeta.
3. Plazo sugerido para la entrega: 4 semanas desde el envío del lote.
4. Se consolidan los libros, se calcula κ, se resuelven los desacuerdos y se publican las erratas y los créditos.

---

## Anexo A. Declaración de la persona revisora

Nombre y apellidos / organización y cargo / correo de contacto (no se publica).

1. ¿Tiene o ha tenido en los últimos 24 meses empleo, contrato, consultoría remunerada, financiación de investigación o créditos de cómputo con Sustraiak Ventures, S.L.U. (Kontta) o con otra organización cuyo sistema pueda evaluarse en KonttaBench? Sí / No. Si sí, cuál y cuándo.
2. ¿Posee participaciones en ellas (salvo fondos indexados) o un familiar cercano trabaja en ellas? Sí / No.
3. ¿Ha recibido regalos o atenciones de ellas por más de 100 € en los últimos 6 meses? Sí / No.
4. ¿Ha sido coautor/a con su personal en los últimos 24 meses? Sí / No.
5. Declaro que revisaré con criterio propio y con fuentes, que no compartiré el material de mi lote y que no usaré sistemas de IA generativa para decidir mis veredictos.
6. Consentimiento de crédito (marque una): ☐ Nombre y organización en agradecimientos y web · ☐ Solo nombre · ☐ Anónimo. Puedo retirarlo escribiendo a hello@konttabench.org; la retirada no obliga a rehacer ediciones ya publicadas, pero mi nombre se retirará de las páginas web y de las ediciones futuras.
7. Tratamiento de mis datos según el aviso de privacidad de KonttaBench. ☐ Lo he leído.

Fecha y firma.
