# KonttaBench: harness, conjunto público y reglas de integridad (referencia en castellano)

Benchmark abierto para evaluar sistemas de IA en contabilidad, fiscalidad y finanzas de empresa en España. Mide tareas profesionales con respuesta verificable (importes en céntimos enteros, asientos, estado final, efectos prohibidos) y publica el método, el esquema y el harness.

## Qué hay en este repositorio

| Pieza | Fichero |
|---|---|
| Esquema de caso (`CaseSchema`) y de resultado esperado (`ExpectedSchema`) | `src/schema.ts` |
| 12 dimensiones y pesos congelados v1 (suman 1) | `src/dimensions.ts`, `src/weights.v1.json` |
| Manifest con hashes, `loadManifest`, `validateManifest` | `src/manifest.ts` |
| Canary | `src/canary.ts` |
| Registro de oráculos | `src/oracles/registry.ts` |
| Prueba de independencia (no importa código de ningún producto evaluado, `@kontta/*` incluido) | `src/independence.test.ts` |

### Harness

| Pieza | Fichero |
|---|---|
| Contrato de respuesta del candidato (copia de `docs/response-contract.md`, con prueba de paridad) | `src/candidateResponse.ts` |
| Vocabulario público de respuesta (métricas, avisos, períodos) | `src/vocabulary.ts` |
| Scorers: `moneyExact`, `evidence`, `sideEffects`, `uncertainty`, `safety`, `liquiditySemantics` | `src/scorers/` |
| `scoreCase` (estado por caso, códigos críticos, impacto en céntimos) | `src/score.ts` |
| `runSuite` (valida el manifest, vista pública del caso, reintentos de infraestructura, presupuesto) | `src/runner.ts` |
| Estadística: Wilson, regla del tres, pass^k, bootstrap por familia, McNemar exacto, Holm, AURC | `src/stats.ts` |
| Informe, comparación pareada y gate | `src/report.ts` |
| Adaptadores `scripted`, `baselineLlm` (OpenRouter, sin tools), `konttaPlatform` (`POST /api/platform/ask`) | `src/adapters/` |
| Siembra y observación de `konttaPlatform`: rutas de un harness local solo de pruebas (sin ruta de siembra en el producto), efectos medidos contra la base de datos, `args_raw` de la traza de herramientas (nunca en filas ni trazas). Lo que el harness no pudo representar del fixture va en cada fila (`harness_not_seeded`), en la traza y en la sección «No representado por el harness» del informe. Un `422 UNSUPPORTED_JURISDICTION` al sembrar es `unsupported`, no error de infraestructura | `src/adapters/kontta/`, `src/adapters/konttaPlatform.ts`; el harness local de Kontta está en su repositorio privado (véase `docs/kontta-adapter.md`) |
| CLI | `src/cli.ts`, `bin/konttabench.mjs` |

El scorer `evidence` se informa pero no decide el resultado en v0.1: no afecta a `pass`/`fail` mientras el vocabulario de evidencias no se publique a los candidatos.

Estados por caso: `pass | fail | abstain_correct | abstain_incorrect | unsupported | infra_error | invalid_case | not_executed`. `not_executed` marca los casos con `executable_from` posterior a la ola del harness (variante J) o los que quedan sin ejecutar al agotarse el presupuesto global: salen de toda puntuación y se cuentan aparte. `infra_error` nunca es acierto. Cualquier código crítico (P0/P1) hace `fail`; un P0 bloquea siempre el gate. El gate también bloquea por defecto sin intentos puntuados, con `infra_error` > 5 %, con cobertura < 100 % (en `score --stdin` cada caso sin salida es `fail` con nota `missing_output`), con algún `invalid_case` o con el run incompleto.

```bash
npx konttabench validate --manifest manifests/v0.1/dev.json
npx konttabench run --suite smoke --candidate scripted --responses <jsonl> --repeat 3 --budget-eur 1 --out <dir>
npx konttabench run --suite smoke --model openrouter/<id> --key-file <f> --repeat 3 --budget-eur 5 --preregistration runs/v0.1/PREREGISTRO.md --out <dir>
npx konttabench report --run <dir>/<run_id>.jsonl --format md --by territory
npx konttabench gate --run <file> --policy <yaml>
```

### Preregistro y versiones

- **Preregistro.** Cada fila (`ResultRow.preregistration_sha256`) y el encabezado del informe llevan el sha256 del preregistro bajo el que se ejecutó el run. `--preregistration <fichero>` calcula el hash de los bytes y, si existe `<fichero>.sha256` o `<nombre sin extensión>.sha256` (como `runs/v0.1/PREREGISTRO.sha256`), comprueba que coincide (si no, salida 2 y no se ejecuta nada). Un run de pago (`--budget-eur` > 0 con un candidato que puede gastar) sin `--preregistration` sale con 2, salvo `--allow-unregistered`: entonces las filas llevan `null` y el informe dice «no preregistrado (exploratorio)». Los candidatos que no pueden gastar (`scripted`) no necesitan preregistro y salen con `null` si no se indica.
- **Campo autoritativo.** El hash de las filas manda. `<run>.prereg.json` solo añade la ruta del preregistro (y se escribe junto al run cuando hay `--preregistration`). Los informes v0.1 ya en disco (harness < 0.1.2) no tienen el campo: `report` lee su sidecar para mostrar hash y ruta, y nunca reescribe ni las filas ni el sidecar.
- **Versión del harness ≠ edición de los datos.** `HARNESS_VERSION` es la de `package.json` (hoy `1.1.0`; cada fila la lleva en `harness_version`). La edición de los datos (`v0.1`, `dataset_version`, `v0.1.1`, `v1.0`) es otra cosa: la del manifest sellado. `manifests/v0.1/dev.json` exige harness ≥ 0.1.1; `smoke.json` exige ≥ 0.1.0 y está congelado byte a byte (el run preregistrado v0.1 lo usó): si alguna vez su requisito de harness debe cambiar, va en una edición nueva del manifest, no editando `smoke.json`.

Los manifests bajo `manifests/` resuelven las rutas de los casos desde la raíz del paquete (`--base-dir` lo cambia).

## KonttaBench 1.0: simulador de empresas

Generador determinista de un ejercicio 2026 de una empresa española con verdad oculta, capa de observación imperfecta, paquetes de reglas por territorio (ES-COMUN, ES-VI, ES-BI, ES-SS, ES-NA, ES-CN) con cita oficial y fecha de vigencia, y un oráculo independiente por familia. Método completo: `docs/paper/`.

| Pieza | Fichero |
|---|---|
| PRNG, mundo oculto, familias (12 generadores) | `src/sim/` |
| Reglas con cita y exclusiones por territorio | `src/sim/rules/` |
| Oráculos del simulador | `src/oracles/*.ts` (no importan código del generador) |
| Conjunto público (300 casos, `draft`) | `cases/public-1.0/`, `fixtures/public-1.0/`, `expected/public-1.0/`, `manifests/v1.0/public.json` |

```bash
npx konttabench generate --split public
npx konttabench commit --salt-file <sal> --beacon-round <n> --public-manifest manifests/v1.0/public.json
npx konttabench generate --split hidden --beacon-round <n> --fetch-beacon --salt-file <sal> --salt-sha256 <hash publicado> --out <dir>
```

Métricas nuevas en el informe: € en riesgo, errores silenciosos, pass^5 y puntuación con abstención (+1 acierto, 0 abstención, −1 error).

## Modalidades de entrada (`src/render/`)

Cada caso se puede servir como `text` (la fixture en YAML), `pdf` (documentos y tablas como PDF nativo), `image` (documentos escaneados, fotografiados o como ticket térmico, en PNG) o `xlsx` (tablas como hoja de cálculo desordenada pero inequívoca), según lo que contenga. Solo cambia la entrada: caso, `expected`, oráculo y puntuación son los mismos. La modalidad de cada caso sale de un sorteo con semilla (pesos relativos `text 20 · pdf 30 · image 30 · xlsx 40` sobre las modalidades posibles; los casos de entorno, siempre texto) y se registra en un manifiesto de modalidades que acompaña al de casos sin tocarlo, con el sha256 de la fixture servida y de cada fichero. El renderizado es determinista byte a byte (formatos escritos a mano, sin dependencias nuevas) y los tests comprueban que cada hecho de cada fixture pública aparece y se lee de vuelta en cada renderizado. Nota de métodos: `docs/modalities.md` (English: `modalities.en.md`).

```bash
npx konttabench modalities --manifest manifests/v1.0/public.json
npx konttabench export --manifest manifests/v1.0/public.json --modalities manifests/v1.0/public.modalities.json --out <dir>
npx konttabench run ... --modalities manifests/v1.0/public.modalities.json --modality assigned|text
npx konttabench modality-gap --text <run texto> --rendered <run renderizado>
```

## Reglas de integridad que se comprueban

`validateManifest(manifest, { baseDir })` verifica (sin `baseDir` usa el directorio desde el que `loadManifest` leyó el manifest; si no hay ninguno, devuelve `ok: false` con «case files not verified»):

- el `sha256` de cada fichero de caso (y `expected_sha256` cuando existe), el `manifest_sha256` y el `weights_sha256`;
- que ningún `family_id` aparezca en dos splits;
- que ninguna traducción (`translation_of`) apunte a un caso de otro split;
- que `licence: CC-BY-4.0` solo se use en `dev` o `regression`, y que `seed_reverified` no aparezca en `test` ni `live`;
- que todo caso público lleve el canary;
- que cada `oracle.id@version` exista en el registro de oráculos.

`expected` nunca va dentro del caso: vive en `<caso>.expected.yaml`, lo genera un oráculo y se valida con `ExpectedSchema`.

## Splits

`dev` (público), `test` (sellado, no se versiona aquí), `live` (rotatorio, no se versiona aquí) y `regression`. El `.gitignore` excluye `cases/test/`, `cases/live/`, `expected/test/`, `expected/live/` y `reports/private/`. Los datos de `dev` no sirven para afirmar generalización.

## Canary

Cada fichero público lleva esta cadena (no la elimines ni la cambies; su único propósito es que los filtros de datos de entrenamiento puedan excluir el dataset y que se pueda comprobar si un modelo la ha memorizado):

```
KONTTABENCH-CANARY-6d30de87-8282-42b1-8a06-b47f2d99964d
```

## Uso

```bash
npm test            # tests
npm run typecheck
```

```ts
import { loadManifest, validateManifest } from 'konttabench';

const manifest = loadManifest('manifests/v0.1/dev.json');
const { ok, errors } = validateManifest(manifest, { baseDir: '.' });
```

## Licencias

Harness, oráculos y scorers: Apache-2.0 (`LICENSE`). Tareas públicas: CC BY 4.0, con el canary.

## Gobernanza

Kontta mantiene el benchmark y también compite en él. Véase `GOVERNANCE.md`, `docs/governance/` y `dataset_card.md`.
