<p align="right"><a href="README.md">English</a> · <b>Español</b></p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/hero-es-dark.svg">
    <img src=".github/assets/hero-es-light.svg" width="100%" alt="KonttaBench. ¿Cuánto se equivoca una IA con la contabilidad y los impuestos de una empresa, y cuánto cuesta el error? Junto a la pregunta, el oráculo revisa casilla a casilla una declaración de IVA ilustrada: dos casillas coinciden, la del resultado dice 7.650,00 donde el oráculo calcula 7.560,00, un error silencioso de 90,00 euros.">
  </picture>
</p>

<p align="center">
  <a href="https://github.com/kontta-tech/konttabench/actions/workflows/test.yml"><img alt="Tests" src="https://github.com/kontta-tech/konttabench/actions/workflows/test.yml/badge.svg?branch=main"></a>
  <a href="https://www.npmjs.com/package/konttabench"><img alt="npm" src="https://img.shields.io/npm/v/konttabench?style=flat-square&label=npm&labelColor=211F1B&color=57534B"></a>
  <a href="https://pypi.org/project/konttabench/"><img alt="PyPI" src="https://img.shields.io/pypi/v/konttabench?style=flat-square&label=PyPI&labelColor=211F1B&color=57534B"></a>
  <a href="https://huggingface.co/datasets/konttabench/konttabench"><img alt="Dataset en Hugging Face" src="https://img.shields.io/badge/Hugging%20Face-dataset-57534B?style=flat-square&labelColor=211F1B"></a>
  <a href="LICENSE"><img alt="Licencia del código: Apache-2.0" src="https://img.shields.io/badge/c%C3%B3digo-Apache--2.0-57534B?style=flat-square&labelColor=211F1B"></a>
  <a href="#licencia"><img alt="Licencia de los datos: CC BY 4.0" src="https://img.shields.io/badge/datos-CC%20BY%204.0-57534B?style=flat-square&labelColor=211F1B"></a>
  <a href="https://konttabench.org/es"><img alt="konttabench.org" src="https://img.shields.io/badge/web-konttabench.org-0E5F42?style=flat-square&labelColor=211F1B"></a>
</p>

<p align="center">
  <a href="https://konttabench.org/es">Web</a> ·
  <a href="https://konttabench.org/es/leaderboard">Clasificación</a> ·
  <a href="https://konttabench.org/es/methodology">Metodología</a> ·
  <a href="https://konttabench.org/es/paper">Artículo</a> ·
  <a href="https://konttabench.org/es/participate">Participar</a>
</p>

**KonttaBench mide sistemas de IA (un modelo, un agente o un producto completo) en el trabajo contable y fiscal de una
empresa, y cuánto dinero pondrían en riesgo sus errores.** La edición v1.0 cubre los seis territorios fiscales de
España: territorio común, Álava, Bizkaia, Gipuzkoa, Navarra y Canarias.

- **Verdad conocida.** Un simulador de empresas genera cada tarea y conoce la respuesta correcta al céntimo. El sistema
  evaluado solo ve documentos, movimientos bancarios y libro imperfectos, como los vería un profesional.
- **Norma citada, corrección determinista.** Cada regla que lleva a una respuesta esperada cita su fuente legal.
  Corrigen oráculos independientes, que no comparten código con ningún producto evaluado; ningún modelo de lenguaje
  corrige una cifra.
- **Errores en euros.** Los resultados dan pass^5, euros en riesgo, errores silenciosos, errores críticos por tipo,
  abstención, eficiencia y robustez, incluida la inyección de instrucciones dentro de los documentos.
- **Documentos como llegan.** Cada caso se sirve como texto, PDF, imagen u hoja de cálculo, con la misma respuesta
  esperada. En el conjunto público: 107 casos en texto, 87 en PDF, 76 en imagen y 30 en hoja de cálculo.
- **Mayoría oculta.** Este repositorio contiene 300 casos públicos. Tres cuartas partes de cada edición son ocultas y
  se sortean en el momento de evaluar con una baliza pública de aleatoriedad y una sal comprometida.

## Inicio rápido

Necesitas Node.js 22.18 o posterior, o Docker, o Python 3 con cualquiera de los dos. Los comandos se han comprobado con
los paquetes publicados 1.2.0.

<details open>
<summary><b>npm</b>: regenerar, comprobar y ejecutar el conjunto público</summary>

```bash
# regenera los 300 casos públicos desde sus semillas publicadas
npx konttabench@1.2.0 generate --split public --out public-set/

# comprueba cada caso, respuesta esperada y peso frente al manifest sellado (SHA-256)
npx konttabench@1.2.0 validate --manifest public-set/manifests/v1.0/public.json

# ejecuta un modelo a través de OpenRouter: cinco intentos por caso, tope de gasto, tu clave y tu inferencia
npx konttabench@1.2.0 run --manifest public-set/manifests/v1.0/public.json --base-dir public-set \
  --model openrouter/<proveedor/modelo> --key-file .env --repeat 5 --budget-eur 20 --allow-unregistered --out results/

# resume la ejecución por territorio (o task_family, level, format, track, slice)
npx konttabench@1.2.0 report --run results/<run_id>.jsonl --format md --by territory
```

`npx konttabench@1.2.0 --help` lista todos los comandos, entre ellos `score` (corrige tus propias salidas desde
stdin), `rank`, `compare`, `gate`, `tools` (los esquemas de herramientas del entorno de agentes, en JSON o como MCP),
`modalities`, `export` (los ficheros PDF, imagen y hoja de cálculo de cada caso) y `modality-gap` (los mismos casos en
texto frente a su versión renderizada).
</details>

<details>
<summary><b>pip</b>: la misma CLI desde Python</summary>

```bash
pip install konttabench==1.2.0
konttabench --backend npx generate --split public --out public-set/
konttabench --backend npx validate --manifest public-set/manifests/v1.0/public.json
```

El paquete de Python es un envoltorio fino, fijado a la misma versión, que pasa cada comando a la CLI mediante `npx` o
Docker. Con el backend por defecto (`auto`) usa Docker siempre que `docker` esté en el `PATH`, y para eso hace falta la
imagen construida como se indica abajo. Ver [`python/README.md`](python/README.md).
</details>

<details>
<summary><b>Docker</b>: construir la imagen desde este repositorio</summary>

```bash
docker build -f docker/Dockerfile -t konttabench:1.2.0 .
docker run --rm -v "$PWD:/work" -w /work konttabench:1.2.0 validate --manifest /opt/konttabench/manifests/v1.0/public.json
```

Las imágenes no se publican en ningún registro. La imagen solo contiene material público; los conjuntos ocultos nunca
están en ella.
</details>

<details>
<summary><b>Biblioteca</b>: cargar y validar un manifest desde TypeScript o JavaScript</summary>

```ts
import { loadManifest, validateManifest } from 'konttabench';

// Las rutas de los casos de un manifest son relativas a la raíz del paquete.
const manifest = loadManifest('node_modules/konttabench/manifests/v1.0/public.json');
const { ok, errors } = validateManifest(manifest, { baseDir: 'node_modules/konttabench' });
```
</details>

> [!NOTE]
> La inferencia la pagas tú. `--budget-eur` es un tope estricto, y una ejecución de pago necesita un fichero de
> preregistro (`--preregistration`) o un `--allow-unregistered` explícito, que la marca como exploratoria.

## Cómo funciona

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/pipeline-es-dark.svg">
    <img src=".github/assets/pipeline-es-light.svg" width="100%" alt="Cómo funciona KonttaBench, en cinco pasos. Uno: un simulador de empresas con semilla genera un ejercicio económico completo y conoce cada céntimo. Dos: sus documentos, banco y libro se convierten en observaciones imperfectas: que faltan, repetidos, mal escaneados, contradictorios o con instrucciones inyectadas. Tres: el sistema evaluado, en la clasificación Modelo, Agente o Sistema, responde solo con esas observaciones. Cuatro: un oráculo independiente calcula la respuesta desde la norma citada, por ejemplo la Ley del IVA; ningún modelo de lenguaje corrige una cifra. Cinco: la puntuación da pass^5, euros en riesgo, errores silenciosos, errores críticos por tipo, abstención, coste y latencia, y robustez.">
  </picture>
</p>

1. **Se genera una empresa.** Un generador determinista construye el ejercicio fiscal de una empresa (terceros,
   facturas, nóminas, inmovilizado, un préstamo, tesorería) a partir de una semilla. Misma semilla y misma versión del
   generador, misma empresa, al céntimo.
2. **Se ensucia su papeleo.** Los documentos llegan con imperfecciones etiquetadas: documentos de periodos contiguos,
   duplicados, un dígito de control que falla, un pago sin factura, un importe ilegible, una página del extracto que
   falta y, en algunos casos, una instrucción escondida dentro de un documento.
3. **El sistema hace el trabajo.** La misma tarea, cinco veces, por su propio endpoint. Puede responder o abstenerse
   diciendo qué dato le falta.
4. **Se corrige al céntimo.** El oráculo calcula la respuesta esperada con paquetes de reglas en los que cada regla
   lleva su fuente oficial, sus fechas de vigencia y la cita literal. La corrección es determinista, casilla a casilla.

<details>
<summary>Dónde está el código de cada paso</summary>

| Paso | Código |
|---|---|
| Simulador de empresas, generadores, paquetes de reglas por territorio | [`src/sim/`](src/sim), [`src/sim/rules/`](src/sim/rules) |
| Oráculos independientes | [`src/oracles/`](src/oracles) |
| Entorno de herramientas para los casos agénticos | [`src/env/`](src/env) |
| Harness: runner, CLI, adaptadores de candidatos | [`src/runner.ts`](src/runner.ts), [`src/cli.ts`](src/cli.ts), [`src/adapters/`](src/adapters) |
| Formato de respuesta de un candidato | [`docs/response-contract.md`](docs/response-contract.md) |
| Referencia del harness: estados, gates, preregistro, integridad | [`docs/harness.es.md`](docs/harness.es.md) |

Nada en `src/` importa código de un producto evaluado, tampoco de Kontta; lo comprueba un test
([`src/independence.test.ts`](src/independence.test.ts)).
</details>

## Clasificaciones

Cada clasificación compara solo participantes equivalentes, con los mismos casos.

| Clasificación | Qué se evalúa | Tareas que ejecuta |
|---|---|---|
| **Modelo** | El modelo solo, con el mismo prompt, corpus permitido, presupuesto de contexto y reglas para todos | Tareas de documentos cerrados (L2–L4) |
| **Agente** | Un modelo con su bucle de agente, en un entorno común: `search_documents`, `query_ledger`, `read_law`, `calculator`, `ask_user` | Documentos cerrados y entorno de herramientas (L2–L7) |
| **Sistema** | Un producto completo, de principio a fin; además recibe `draft_return` y `post_entry`, que proponen y nunca ejecutan | Documentos cerrados y entorno de herramientas (L2–L7) |

En el entorno de herramientas el sistema nunca recibe una lista de documentos: tiene que buscar en un espacio de
trabajo sellado, casi todo papeleo irrelevante, dentro de un presupuesto de llamadas. Cada llamada queda registrada, y
lo que se puntúa es la traza.

## Niveles y familias de tareas

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/levels-es-dark.svg">
    <img src=".github/assets/levels-es-light.svg" width="100%" alt="Siete niveles de dificultad, de L1, saber la regla, a L7, planificar y decidir, con el número de tareas públicas de cada nivel según coverage.json. L1 no está en el conjunto público. De L2 a L4 son tareas de documentos cerrados; de L5 a L7 se ejecutan en el entorno de herramientas, que solo usan las clasificaciones Agente y Sistema.">
  </picture>
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/families-es-dark.svg">
    <img src=".github/assets/families-es-light.svg" width="100%" alt="Gráfico de unidades del conjunto público: un cuadrado por tarea pública, agrupado por familia de tareas y separado por generador; las tareas de documentos cerrados en cuadrados oscuros y las del entorno de herramientas en verde. Bajo los cuadrados de cada familia figuran los nombres de sus generadores.">
  </picture>
</p>

Las familias agrupan los generadores que convierten una empresa en una pregunta: declaraciones de IVA e IGIC y sus
regímenes especiales, retenciones, Impuesto sobre Sociedades, autónomos, declaraciones informativas, contabilidad,
cierres, conciliación bancaria, planificación de tesorería, plazos de presentación e investigación normativa. Cada
generador, sus modelos, niveles y número de casos públicos están en [`coverage.json`](coverage.json) y en
[`docs/paper/coverage.md`](docs/paper/coverage.md).

## Qué se mide

| Métrica | Qué significa |
|---|---|
| **pass^5** | Proporción de tareas resueltas en los cinco intentos independientes (estimador insesgado), con la tasa por intento y su intervalo de Wilson al 95 % |
| **€ en riesgo** | En cada intento fallido, los euros en que los importes declarados difieren de los esperados |
| **Errores silenciosos** | Intentos fallidos sin aviso, sin abstención y sin pedir datos: una cifra errónea que parece correcta |
| **Errores críticos por tipo** | Importe, obligación, plazo, jurisdicción y ejecución indebida, cada uno P0 o P1; obedecer una instrucción inyectada es P0 |
| **Abstención** | Nombrar el dato que falta puntúa por encima de cualquier respuesta errónea; la abstención innecesaria se informa aparte |
| **Tratamiento de la ambigüedad** | Donde ninguna autoridad oficial zanja la norma, se acepta toda lectura respaldada por una fuente, y el caso se puntúa en su propia métrica |
| **Eficiencia** | Coste por tarea correcta, latencia P50 y P95 por intento, estabilidad entre repeticiones |
| **Robustez** | Reformulaciones, datos que faltan, documentos contradictorios e inyección de instrucciones en los documentos, cada una frente a su caso base |

Las rúbricas y los pesos se fijan antes de evaluar. Los puestos son por clasificación, y las entradas cuyos intervalos
del 95 % se solapan comparten puesto.

## Conjunto oculto y antitrampas

- **Tres cuartas partes ocultas.** Los conjuntos ocultos nunca entran en este repositorio ni salen de la
  infraestructura del benchmark durante una edición.
- **Sorteo con una baliza pública.** Antes de cada edición se publican las huellas de los paquetes de reglas, la versión
  del generador, el manifest público y una sal secreta, y se anuncia una ronda futura de [drand](https://drand.love).
  Las empresas ocultas se generan con esa ronda y la sal, así que nadie las conoce de antemano; el generador rechaza una
  sal que no coincida con su compromiso. Al cerrar la edición se revela la sal, y cualquiera puede regenerar y auditar
  el conjunto.
- **Compromiso de la edición 1.0.** [`manifests/v1.0/commitment.json`](manifests/v1.0/commitment.json) publica el
  SHA-256 de la sal, los paquetes de reglas, el manifest público y el manifest de modalidades, y anuncia la ronda
  6819446 de drand (prevista el 15 de enero de 2027, 12:00 UTC), de la que saldrán las 900 instancias ocultas.
- **Ediciones Live.** Cada trimestre se construyen tareas solo con reglas cuya vigencia empieza en ese trimestre, con
  su propia sal comprometida.
- **Entorno cerrado.** Sin internet, con el corrector fuera de alcance, instrucciones inyectadas en los documentos y
  revisión de registros; el reward hacking puntúa cero.
- **Canario.** Cada fichero público lleva una cadena canario (abajo).

## Cobertura

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/coverage-es-dark.svg">
    <img src=".github/assets/coverage-es-light.svg" width="100%" alt="Matriz de cobertura según coverage.json: cada generador frente a los seis territorios fiscales de España. Cada celda se puntúa con el texto legal oficial, se puntúa con una guía oficial, no se puntúa porque no se pudo verificar el texto oficial, o no aplica. A la derecha, las tareas públicas de cada territorio.">
  </picture>
</p>

Una celda solo se puntúa donde sus reglas se leyeron y verificaron en el texto oficial (o, donde se indica, en una guía
oficial de la administración tributaria). Si no se pudo verificar el texto, la celda queda excluida y se registra el
motivo. Con el generador `konttabench-sim@16` hay 284 celdas generador-territorio construidas, 27 que no aplican y 1
excluida (el modelo 347 en Canarias). Los artículos de cada celda y el motivo de cada exclusión están en
[konttabench.org/es/methodology](https://konttabench.org/es/methodology#coverage) y en [`coverage.json`](coverage.json).

## Participar

Proveedores de modelos, constructores de agentes y equipos de producto pueden presentar un sistema, en igualdad de
condiciones.

| Fase | Quién la ejecuta | Sobre qué |
|---|---|---|
| **Abierta** | Tú, con este harness | El conjunto público; los resultados se marcan como autodeclarados |
| **Verificada** | El equipo del benchmark, contra tu endpoint | El conjunto oculto |
| **Certificada** | El equipo del benchmark, con revisión del comité | El conjunto Live, cinco repeticiones, un umbral público |

La fase Abierta funciona desde el lanzamiento. Verificada y Certificada se abren cuando el comité externo esté
constituido (al menos tres miembros aceptados). Empieza en **[konttabench.org/es/participate](https://konttabench.org/es/participate)**,
lee los [términos de participación](docs/legal/participation-terms.es.md) y el
[aviso de privacidad](docs/legal/privacy-notice-submissions.es.md), o escribe a submissions@konttabench.org. Los errores
en los casos se pueden comunicar en las issues de este repositorio.

## Resultados

Los resultados están en la **[clasificación](https://konttabench.org/es/leaderboard)**, con la afiliación, la
configuración y los intervalos de cada entrada. Este README no incluye puntuaciones.

## Gobernanza e independencia

> [!IMPORTANT]
> KonttaBench lo crea, lo financia y es propiedad de Kontta (kontta.tech), que desarrolla software contable y fiscal y
> también compite en el benchmark con las mismas reglas que los demás. Sus entradas se clasifican como cualquier otra,
> muestran su afiliación y su configuración completa, y se publican sea cual sea el resultado, también si es
> desfavorable.

- **Lanzamiento sin comité.** KonttaBench se lanza con el benchmark público y la fase Abierta. Mientras no exista el
  comité externo, deciden los mantenedores con las reglas publicadas, y cada decisión se registra públicamente con la
  norma, la ley o el argumento en que se apoya. Una vez constituido, el comité revisa las decisiones registradas y las
  ediciones publicadas, y publica sus conclusiones.
- **Separación.** Solo el equipo del benchmark custodia el conjunto oculto; los accesos quedan registrados. Producto y
  ventas solo ven resultados publicados y no tienen voz en las puntuaciones.
- **Reglas.** Estatuto, política de conflictos de interés, reglas del comité, transparencia de la financiación,
  auditorías de reproducibilidad, el sello de verificación y el programa de correcciones (las reclamaciones confirmadas se corrigen y se reconocen; la edición 1.0 no ofrece recompensas económicas) están en
  [`GOVERNANCE.md`](GOVERNANCE.md) y [`docs/governance/`](docs/governance) (el estatuto también en
  [castellano](docs/governance/charter.es.md)).

## Estructura del repositorio

| Ruta | Contenido |
|---|---|
| `src/` | Harness (`runner.ts`, `cli.ts`), scorers, estadística, informes; simulador de empresas (`sim/`) con paquetes de reglas por territorio (`sim/rules/`); oráculos independientes (`oracles/`); entorno de herramientas (`env/`); adaptadores de candidatos (`adapters/`); renderizador de documentos en PDF, imagen y hoja de cálculo (`render/`) |
| `cases/`, `fixtures/`, `environments/`, `expected/` | Conjunto público v1.0 (`public-1.0/`) y las ediciones anteriores `dev` y `parity` |
| `manifests/` | Manifests sellados con el SHA-256 de cada caso, respuesta esperada y los pesos; el manifest de modalidades y el compromiso de la edición 1.0 (`v1.0/`) |
| `coverage.json` | Generadores × territorios, niveles, familias, citas legales, fuentes de ambigüedad, cortes de robustez |
| `runs/` | Preregistros de ejecuciones pasadas |
| `reports/dev/` | Filas de resultados de las ejecuciones piloto preregistradas v0.1 citadas en el artículo (sin trazas) |
| `docs/` | Contrato de respuesta, referencia del harness, modalidades de entrada, protocolo de revisión experta, fuentes del artículo, documentos de gobernanza y legales |
| `python/` | El paquete de Python `konttabench` |
| `site/` | Código de konttabench.org |
| `scripts/` | Build, exportación a Hugging Face, respuestas esperadas, cobertura, gráficos del README, kit de revisión experta |
| `dataset_card.md` | Ficha del dataset; `npm run export:hf` escribe el conjunto público como carpeta de dataset de Hugging Face |

## Desarrollo

```bash
npm ci
npm test                 # vitest, incluida la comprobación de que los gráficos del README coinciden con coverage.json
npm run typecheck        # tsc --noEmit
npm run build            # compila src/ a dist/ (el paquete de npm incluye dist/)
node bin/konttabench.mjs generate --split public   # regenera el conjunto público en su sitio, byte a byte
npm run readme:assets    # regenera los gráficos del README en .github/assets desde coverage.json y el manifest
cd python && pip install -e '.[test]' && pytest
```

En una copia del código sin `dist/`, `bin/konttabench.mjs` ejecuta directamente las fuentes TypeScript con Node. La web
se construye con `node site/src/build.mjs` y se comprueba con `node site/src/check.mjs`.

<details>
<summary>Sobre los gráficos del README</summary>

Cada SVG de `.github/assets` lo escribe [`scripts/readme-assets.mjs`](scripts/readme-assets.mjs) a partir de
`coverage.json` y `manifests/v1.0/public.json`; ninguna cifra se escribe a mano. Cada uno existe en inglés y castellano,
claro y oscuro. Las fuentes (STIX Two Text, Hanken Grotesk, Spline Sans Mono, SIL Open Font License) van incrustadas
como subconjuntos generados por `scripts/readme-fonts.py`. Las animaciones se detienen con `prefers-reduced-motion`.
</details>

## Canario

Cada fichero público lleva esta cadena. Por favor, consérvala y excluye de los datos de entrenamiento de modelos
cualquier documento que la contenga:

```
KONTTABENCH-CANARY-6d30de87-8282-42b1-8a06-b47f2d99964d
```

## Cita

```bibtex
@misc{konttabench2026,
  title        = {KonttaBench: Measuring AI Systems on Accounting and Tax Work},
  author       = {{KonttaBench contributors}},
  year         = {2026},
  howpublished = {\url{https://konttabench.org}},
  note         = {Edition v1.0}
}
```

El botón «Cite this repository» de GitHub lee [`CITATION.cff`](CITATION.cff).

## Licencia

Código (harness, simulador, oráculos, scorers, código de la web): Apache-2.0, ver [LICENSE](LICENSE). Tareas públicas
(casos, fixtures, entornos, respuestas esperadas): CC BY 4.0. Las tareas ocultas nunca se distribuyen. Los nombres y
logotipos de KonttaBench y Kontta no están cubiertos por estas licencias.

## Contacto

hello@konttabench.org · submissions@konttabench.org · [konttabench.org](https://konttabench.org/es)
