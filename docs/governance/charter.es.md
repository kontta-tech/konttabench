# Estatuto de KonttaBench

Versión 1.0 (12-12-2026). Los cambios siguen el §12 y se registran con número de versión.

## 1. Propósito

KonttaBench mide lo bien que los sistemas de IA hacen trabajo real de contabilidad e impuestos para empresas, y cuánto dinero pondrían en riesgo sus errores. Empieza por los seis territorios fiscales de España (territorio común, Álava, Bizkaia, Gipuzkoa, Navarra y Canarias) y crece mediante paquetes de jurisdicción.

## 2. Propiedad, financiación y conflicto de interés

KonttaBench es un proyecto de Kontta (kontta.tech), que lo creó, lo financia y es su titular. Kontta desarrolla software de contabilidad e impuestos. **Esto es un conflicto de interés y lo reconocemos públicamente.** La separación operativa que describe este estatuto reduce el conflicto; no equivale a independencia jurídica. El traslado de KonttaBench a una entidad neutral se estudiará cuando el proyecto alcance una escala que lo justifique.

**Kontta compite, con transparencia y en igualdad de condiciones.** Las entradas de Kontta se clasifican como las de cualquiera, muestran su afiliación y su configuración completa (versiones, proveedores de modelos, herramientas) y se publican sea cual sea el resultado, también cuando otros sistemas las superan. Kontta nunca se presenta como dueña de un modelo fundacional propio cuando su entrada es un sistema construido sobre modelos de terceros. Ganar no es condición del éxito de KonttaBench: si un competidor supera al sistema de Kontta, la respuesta es mejorar el sistema, no cambiar las reglas.

Kontta solo puede citar resultados de KonttaBench en su publicidad mostrando la afiliación y con un enlace a la metodología.

## 3. Principios

1. **Verdad conocida, ley citada.** Las tareas salen de empresas simuladas cuya vida económica se conoce al céntimo. Cada regla que se usa para obtener una respuesta esperada cita su fuente legal (ley, artículo, instrucciones oficiales del modelo) y el razonamiento. La corrección es determinista siempre que la respuesta esté determinada; ninguna IA decide si una cifra está bien.
2. **La ambigüedad se mide, no se esconde.** Cuando la ley admite más de una lectura, el caso se intenta resolver primero con criterio oficial: consultas vinculantes de la Dirección General de Tributos, doctrina del TEAC, jurisprudencia del Tribunal Supremo o sus equivalentes forales. Si alguno lo resuelve, el caso lo cita y se puntúa normalmente. Los casos que siguen siendo ambiguos se puntúan en una métrica aparte de **gestión de la ambigüedad**, que no se mezcla con la exactitud principal: se acepta toda lectura respaldada por una fuente citada; un sistema acierta si reconoce la ambigüedad y declara el criterio que aplica con su fundamento o pregunta por el dato que la resuelve; falla si da una única cifra con seguridad y sin avisar, o una lectura que ninguna fuente respalda. Ninguna lectura, tampoco la de Kontta, tiene privilegio. Cuando se incorporen revisores expertos, los casos con respuesta clara tras doble revisión humana y arbitraje independiente pasarán a la puntuación normal.
3. **Cualquiera puede impugnar una respuesta.** Cada respuesta esperada se obtiene de la ley citada y de un oráculo independiente, y cualquiera puede impugnarla. Cada reclamación confirmada se corrige en una versión nueva de la tarea, se registra públicamente y se reconoce; la edición 1.0 no ofrece recompensas económicas (`bounty-rules.md`).
4. **Igualdad.** Los mismos límites, presupuestos, herramientas y reglas para todos los participantes de un track. Se publican configuraciones y afiliaciones. El titular no tiene ventaja.
5. **El dinero nunca compra posición.** Ningún patrocinador, proveedor de créditos, socio o cliente, ni ningún interés comercial de Kontta, puede ver el conjunto oculto, influir en una puntuación o clasificación, ni comprar un puesto, un cambio de metodología o un resultado (§9 y `funding-transparency.md`).
6. **Los errores se expresan en dinero y por tipo.** Los resultados informan del dinero en riesgo, los errores silenciosos y los errores críticos por tipo junto a la exactitud, con intervalos; las diferencias pequeñas no se presentan como superioridad.

## 4. Tracks

Cada track compara solo participantes equivalentes.

| Track | Qué se evalúa | Condiciones | Entrada de Kontta |
|---|---|---|---|
| **Modelo** | Un modelo solo | Mismo prompt, corpus permitido, presupuesto de contexto y reglas de herramientas; se documentan temperatura, versión y número de intentos | Solo si Kontta tiene un modelo propio evaluable |
| **Agente** | Un modelo con su bucle de agente | Entorno común estandarizado, herramientas equivalentes, permisos, presupuesto de llamadas y estado inicial reproducible | Kontta Intelligence |
| **Sistema** | Un producto completo en casos de principio a fin | Empresas simuladas; se comprueban el resultado contable, los invariantes, las obligaciones y la evidencia; sin credenciales reales ni presentaciones reales | Kontta Platform |

## 5. Órganos

| Órgano | Composición | Funciones |
|---|---|---|
| **Comité externo** (consejo científico) | Profesionales fiscales, contables, académicos y expertos en evaluación; 3 puestos al inicio, hasta 5; el objetivo es una mayoría externa y, mientras Kontta no ocupe ningún puesto, todos sus miembros son externos. Convocatoria abierta de candidaturas; los miembros aparecen cuando aceptan (`council-rules.md`) | Aprueba la metodología y las ediciones; revisa conflictos; resuelve recursos; concede la Certificación; publica sus actas |
| **Equipo del benchmark** | Personal de Kontta asignado a KonttaBench | Construye y ejecuta el benchmark, el simulador, los oráculos y la web |
| **Auditor de reproducibilidad** | Un grupo universitario por edición (`reproducibility-audit.md`) | Reejecuta y comprueba una muestra de cada edición |
| **Socios de jurisdicción** | Una organización por paquete de país (`jurisdiction-pack-spec.md`) | Fuentes normativas, revisores locales, difusión |

## 6. Controles de gobernanza

1. **Separación de equipos.** El equipo del benchmark y los equipos de producto de Kontta están separados en repositorios, permisos, infraestructura, presupuesto y responsables. Quien construye las entradas de Kontta no escribe, revisa ni corrige tareas. Nadie de ventas, del router, del marketplace ni de ninguna función comercial accede al conjunto oculto, y todo acceso a material oculto queda registrado.
2. **Preregistro.** Antes de producir resultados, cada edición publica su protocolo, métricas y pesos, fecha de corte, criterios de aceptación, tamaños de muestra y criterios de exclusión, con compromisos SHA-256 sobre las reglas, el código, la versión del generador y el conjunto público, un compromiso sobre una sal secreta y la ronda del faro público de aleatoriedad de la que saldrán las instancias ocultas. Lo no preregistrado se marca como exploratorio.
3. **Igualdad.** Los mismos límites para todos en un track; se publican la configuración y la afiliación de cada entrada (§3.4).
4. **Calendario de publicación.** Los resultados se publican según un calendario anunciado antes de cada edición, favorables y desfavorables por igual. Se conservan todas las versiones y las correcciones quedan visibles en un registro público de cambios.
5. **Confidencialidad.** La información privada de los participantes (endpoints, credenciales, resultados no publicados, registros) nunca llega a los equipos de ventas ni comerciales de Kontta.
6. **Recursos.** Cualquier participante puede recurrir una puntuación, una descalificación o una corrección. El recurso recibe una resolución escrita y motivada y, cuando procede, una reevaluación documentada. Kontta no tiene veto sobre los resultados ni sobre la resolución de los recursos.
7. **Certificación.** La Certificación se cobra por evaluación, nunca por aprobación: el precio es el mismo sea cual sea el resultado. Tiene un umbral público, un alcance temporal y las versiones que cubre, y se puede revocar (`verified-mark.md`). El cobro está separado de la decisión de certificar, que toma el comité externo.

## 7. Fases y lanzamiento

- **Abierta:** cualquiera ejecuta el conjunto público y envía el fichero de resultados; los resultados se marcan como autodeclarados.
- **Verificada:** el conjunto oculto, ejecutado por el equipo del benchmark contra el endpoint del participante.
- **Certificada:** el conjunto «Live» del trimestre, cinco repeticiones y revisión de los registros de ejecución por el comité externo.

**El lanzamiento incluye el benchmark público y la fase abierta, sin esperar al comité externo. Las fases verificada y certificada se abren cuando exista el comité externo.** Mientras no exista el comité externo, decide el equipo del benchmark con las reglas publicadas, y cada decisión se registra públicamente con la norma, la ley o el argumento en que se basa. Los puestos del comité siguen abiertos y se envían las invitaciones; el comité asume estas decisiones cuando se constituye y puede revisar las ya tomadas.

## 8. Participación y coste

Una única forma de participar, según las condiciones de participación publicadas. Cada participante paga su propia inferencia; KonttaBench paga el entorno de ejecución y los modelos de referencia que decide medir. Cupos: una ejecución verificada por organización cada 30 días, como máximo 20 al mes en total, con cola pública.

## 9. Política de conflicto comercial

1. Ventas, el router de Kontta y el marketplace nunca deciden ni influyen en las puntuaciones.
2. Las ofertas de integración nunca condicionan los resultados, y la inclusión en el benchmark nunca depende de una integración con Kontta.
3. El router de Kontta solo puede usar métricas publicadas de KonttaBench o pruebas de producción separadas, nunca datos privados del benchmark.
4. La financiación de una parte evaluada se declara y nunca cambia las reglas.
5. Un resultado de KonttaBench no da a Kontta ningún derecho sobre la tecnología evaluada; usarla en el producto de Kontta requiere una licencia de su titular.
6. Ninguna posición favorable está a la venta, de ninguna forma.

## 10. Dinero y servicios

La financiación, los créditos y los patrocinios siguen `funding-transparency.md`. KonttaBench puede vender servicios en torno al benchmark (evaluaciones privadas, Certificación, pruebas continuas, auditorías de modelos a medida, una API de métricas, licencias de herramientas de evaluación). Los resultados públicos básicos siguen abiertos a todos, y el cobro está siempre separado de cualquier puntuación o decisión de certificación.

## 11. Licencias

Código: Apache-2.0. Tareas públicas: CC BY 4.0 con cadena canary. Las tareas ocultas no se distribuyen nunca.

## 12. Cambios en este estatuto

Se proponen por escrito, se publican 30 días para comentarios y se registran con número de versión. Cuando el comité externo tenga al menos tres miembros, un cambio necesita además su mayoría. Ningún cambio puede permitir que el dinero, el patrocinio o el interés de Kontta afecten a una puntuación o clasificación, ni dar a Kontta veto sobre los resultados.

## 13. Contacto

hello@konttabench.org · submissions@konttabench.org
