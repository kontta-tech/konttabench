# Cómo enviar el paper de KonttaBench a arXiv

Guía para quien envíe el paper. Comprobada el 13 de diciembre de 2026 con las páginas de ayuda de arXiv que se citan en cada paso. arXiv cambia sus normas a menudo: si algo no coincide, manda lo que diga arXiv ese día.

## 0. Antes de empezar (decisiones tuyas)

1. **Autoría.** El bloque de autor está al principio de `main.tex` (`\kbAuthorName`, `\kbAuthorAffiliation`, `\kbAuthorContact`, marcado con `% AUTHORS: confirm before submission`). Ahora pone «Eriz · KonttaBench · hello@konttabench.org». arXiv exige nombre real y una afiliación actual y verdadera; declarar mal la identidad o la afiliación es motivo de retirada ([metadatos](https://info.arxiv.org/help/prep.html)). KonttaBench no es una entidad jurídica: valora poner «Sustraiak Ventures, S.L.U.» como afiliación (o «KonttaBench, Sustraiak Ventures, S.L.U.»). Tras cambiarlo, vuelve a generar el paquete (paso 3).
2. **Uso de IA generativa.** arXiv pide declarar en el propio trabajo cualquier uso significativo de herramientas de IA generativa de texto, y recuerda que quien firma responde de todo el contenido ([política de moderación](https://info.arxiv.org/help/moderation/index.html), apartado «Policy for authors' use of generative AI language tools»). El texto actual no lo declara. Si se ha usado IA para redactar o para el código, añade una frase en la sección «Disclosure» de `main.tex`, por ejemplo: *«Parts of the code and of this text were drafted with generative AI tools under the author's direction; the author reviewed them and takes full responsibility for the content.»*
3. **Enlaces vivos.** La sección «Availability» enlaza https://github.com/kontta-tech/konttabench, https://huggingface.co/datasets/konttabench/konttabench, https://konttabench.org y los paquetes `konttabench` de npm y PyPI. Comprueba que todos son públicos antes de enviar: un moderador puede abrirlos, y lo publicado en arXiv no se puede borrar.
4. **Licencia.** CC BY 4.0, igual que las tareas públicas. La licencia que eliges en arXiv es irrevocable para esa versión ([licencias](https://info.arxiv.org/help/license/index.html)).

## 1. Crear la cuenta

1. Regístrate en https://arxiv.org/user/register con tu nombre real. Si tienes un correo de una universidad o un centro de investigación, añádelo; un correo de empresa o de `konttabench.org` no cuenta como institucional.
2. Si alguna vez has sido coautor de un paper en arXiv, reclama su autoría desde tu cuenta ([endorsement](https://info.arxiv.org/help/endorsement.html)).

## 2. Conseguir el aval (endorsement)

- Desde el **21 de enero de 2026** un correo institucional ya no basta para quedar avalado. Hay dos vías: (a) correo institucional **y** autoría previa de un paper aceptado en el mismo dominio de aval; o (b) **aval personal** de un autor establecido de arXiv en ese dominio ([blog de arXiv, 21-01-2026](https://blog.arxiv.org/2026/01/21/attention-authors-updated-endorsement-policy)). Lo más probable es que te toque la vía (b).
- Cómo pedirlo ([endorsement](https://info.arxiv.org/help/endorsement.html)):
  1. Empieza un envío nuevo y elige la categoría principal (abajo). arXiv te manda un correo con un **código de aval** de seis caracteres y un enlace.
  2. Busca a alguien que te conozca o que trabaje en el tema. En la página de resumen de cualquier paper de arXiv, el enlace «Which authors of this paper are endorsers?» dice quién puede avalar. Candidatos naturales: autores de los benchmarks que cita el paper (por ejemplo TaxCalcBench, τ-bench, HAL o APEX-Accounting).
  3. Escríbele con el código, una línea sobre el trabajo y, si quieres, el PDF. Quien avala no revisa el paper; solo comprueba que encaja en el área.
  4. arXiv pide expresamente **no escribir a muchos posibles avalistas a la vez** ni insistir a la misma persona.
- El personal de arXiv no puede avalar ni saltarse el requisito.

## 3. Generar el paquete

Desde la raíz del repositorio:

```bash
docs/paper/arxiv/arxiv-package.sh
```

El script comprueba que `coverage.tex`, `commitment.tex` y `pilots.tex` coinciden con lo que generan hoy los scripts, compila con tectonic, guarda `main.bbl` y deja en `BUILD_ROOT` (por defecto `$TMPDIR/konttabench-paper-build/`; `TECTONIC` indica el binario si no está en el PATH):

- `konttabench-arxiv-AAAAMMDD.tar.gz`: `main.tex`, `coverage.tex`, `commitment.tex`, `pilots.tex`, `results.tex` y `main.bbl` (no hay figuras);
- `konttabench-arxiv-AAAAMMDD.pdf`: el PDF de referencia para comparar con el que genere arXiv.

arXiv usa el `.bbl` si está y su nombre coincide con el `.tex` principal ([TeX en arXiv](https://info.arxiv.org/help/submit_tex.html)); por eso `refs.bib` no va en el paquete.

## 4. Rellenar el envío

En https://arxiv.org/submit:

| Campo | Qué poner |
|---|---|
| Licencia | CC BY 4.0 (Creative Commons Attribution 4.0) |
| Categoría principal | **cs.AI** (Artificial Intelligence) |
| Categorías cruzadas | **cs.CL** (Computation and Language), **cs.LG** (Machine Learning) |
| Ficheros | Sube el `.tar.gz` tal cual |
| Title | `KonttaBench: Measuring AI Systems on Accounting and Tax Work with Simulated Companies and Known Ground Truth` |
| Authors | El nombre completo que confirmes en el paso 0 (debe coincidir con el PDF) |
| Comments | `23 pages, 7 tables. Code: https://github.com/kontta-tech/konttabench ; public tasks (CC BY 4.0): https://huggingface.co/datasets/konttabench/konttabench ; site: https://konttabench.org` |
| Report-no, Journal-ref, DOI | Vacíos |
| ACM-class | Opcional; se puede dejar vacío |

**Por qué cs.AI como principal.** Es la categoría de los benchmarks de agentes más cercanos que cita el paper (τ-bench, OSWorld, TaxCalcBench, HAL, HCAST); cs.CL recoge los benchmarks de modelos de lenguaje (SWE-bench, GAIA, TaxPraBen, APEX-Accounting) y cs.LG cubre la metodología de evaluación ([taxonomía de categorías](https://arxiv.org/category_taxonomy)). Los moderadores pueden reclasificar o quitar categorías cruzadas.

**Abstract** (1.775 caracteres; el límite es 1.920 y solo admite ASCII, por eso «Álava» va como `\'Alava` ([metadatos](https://info.arxiv.org/help/prep.html))). Pega exactamente esto:

```
Accounting and tax work differs from most tasks used to evaluate AI systems: errors cost money, and many are silent, because a wrong tax figure looks like a right one. We describe KonttaBench, an open benchmark for AI models, agents and complete systems on company accounting and tax work in the six tax territories of Spain: the common territory, \'Alava, Bizkaia, Gipuzkoa, Navarra and the Canary Islands. Tasks come from a seeded company simulator that knows the correct answer to the cent; the system under evaluation sees only imperfect documents, served as text, PDF, images or spreadsheets with the same expected answer. Every rule cites the official source it was read in, and grading is deterministic, by oracles that share no code with any evaluated product and are cross-checked by independent reference solvers. Edition 1.0 has 52 generators over 284 built generator-territory cells, from closed-document calculations to tool-using environment tasks, with 300 public and 900 hidden instances; the hidden instances are drawn from a committed salt and a future drand beacon round. Cases where the law admits several unsettled readings are scored separately, accepting every source-supported reading. We report reliability (pass^5), money at risk, silent errors, critical errors by type, abstention, cost and robustness, and rank entries as tied when their intervals overlap. No case has yet been reviewed by human experts. Edition 1.0 has not been run; we report its commitment and two preregistered cost pilots, which showed that a 2,000-token output cap truncated answers and that real cost stayed below the projection. KonttaBench is funded and maintained by Sustraiak Ventures, S.L.U., which also builds a system that competes in it; we describe the safeguards.
```

Si cambias el abstract en `main.tex`, cambia también este bloque: deben decir lo mismo.

## 5. Revisar y enviar

1. arXiv compila el paquete y te enseña el PDF. Compáralo con `konttabench-arxiv-AAAAMMDD.pdf`: mismas 23 páginas, bibliografía con 32 referencias, tablas en su sitio. No puedes terminar el envío sin ver el PDF.
2. Revisa la ficha final (título, autor, abstract, categorías, licencia) y envía.

## 6. Moderación: qué esperar

- La moderación de arXiv **no es revisión por pares**; los moderadores comprueban que el trabajo es investigación con interés académico, bien preparada y en la categoría correcta, y pueden reclasificarlo o rechazarlo sin dar explicaciones ([moderación](https://info.arxiv.org/help/moderation/index.html)). No se puede contactar a los moderadores directamente.
- Desde el **31 de octubre de 2025**, la sección de informática (CS) solo acepta artículos de revisión o de posición si ya han pasado revisión por pares ([blog de arXiv, 31-10-2025](https://blog.arxiv.org/2025/10/31/attention-authors-updated-practice-for-review-articles-and-position-papers-in-arxiv-cs-category/)). Este paper es un artículo de investigación (benchmark, datos, código y mediciones), el tipo principal que acepta arXiv ([tipos de contenido](https://info.arxiv.org/help/policies/content-types.html)). Riesgo a tener en cuenta: no trae resultados de la edición 1.0, y una parte importante es gobernanza; si un moderador lo leyera como documento de posición podría rechazarlo. Lo que juega a favor: el simulador, los oráculos, el conjunto público, el compromiso de la edición y los pilotos son trabajo original y verificable.
- Ser autor de empresa no está prohibido. Lo que arXiv exige es afiliación verdadera y que el texto sea académico y de tono neutral; el conflicto de interés ya está declarado en el abstract, en la sección de gobernanza y en «Disclosure».
- arXiv también puede rechazar trabajos que necesiten mucha revisión. Antes de enviar, léelo entero una vez en el PDF.

## 7. Después

- La comprobación de calidad suele tardar de uno a cuatro días. Se anuncia de domingo a jueves; el identificador (`AAMM.NNNNN`) se asigna al anunciarse y no puede pedirse antes ([disponibilidad](https://info.arxiv.org/help/availability.html)).
- Cuando tengas el identificador: rellena el enlace `arxiv` de `site/src/data/paper.json` (hoy `url: null`) y el campo `year`/`bibkey` si cambian, y añádelo al README del repositorio público.
- Para corregir algo después, se sube una versión nueva (v2); la v1 queda pública para siempre.
