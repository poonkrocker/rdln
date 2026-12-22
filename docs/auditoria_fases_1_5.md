# Informe de Auditoría Técnica — Fases 1 a 5 y Explotación del Sistema de Shows

- **Repositorio:** `poonkrocker/rdln` (*El Rey de la Noche*)
- **Commit auditado (`main`):** `c1934fe` (`origin/main` sincronizado, CI y `Build and publish app/` en `success`)
- **Rama de trabajo para correcciones:** `test` (sin modificar `main`)
- **Fecha de auditoría:** 22 de diciembre de 2026

> **Estado de la app en `main`:** La app compilada (`app/`) ya estaba actualizada y publicada en `main` (`c1934fe`). Los workflows `CI` (`50989738323`) y `Build and publish app/` (`50989738238`) finalizaron con `success`.

---

## A. Resumen ejecutivo

El proyecto cuenta con una base determinista sólida (`deriveSeed`, `resolveWeek`, `migrateGameState`), **39/39 tests unitarios pasando** y **0 soft-locks** en simulaciones de 52, 260 y 520 semanas. Sin embargo, la auditoría profunda comprobó **exploits estructurales graves (P0)** y **desajustes económicos/de integración (P1/P2)** que permiten multiplicar ingresos sin fricción real y que habían quedado ocultos por un bot `exploit_shows` defectuoso.

Principales conclusiones sobre `main` (`c1934fe`):

1. **Exploit crítico de repetición y capitalización intra-semana (`P0-01`, `P0-02`):** Un jugador en Escalafón 7 puede programar **3 shows idénticos** del mismo artista en el mismo local durante la misma semana con **menos de la mitad del capital requerido** (`$2.5M` frente a `$7.3M` de inversión previa acumulada). El ingreso de taquilla/barra de la fecha #1 se acredita antes de validar la fecha #2 (`weeklyResolver.ts:1068`), y **la convocatoria y la ganancia crecen en cada repetición** (`1,191 -> 1,238 -> 1,286` personas en local alquilado).
2. **Hiper-rentabilidad de locales propios (`P1-01`):** Con un local propio (`Patio de Alberdi`, precio `$6.4M`), 3 shows repetidos generan **`+$24,814,072` netos en una sola semana** (repago en `0.26` semanas). Un bot real que repite el par `(local, artista)` más rentable alcanza **`$606,026,808`** en 52 semanas (**17.3×** el guardrail de `$35M`), **`$5.83B`** en 260 semanas y **`$13.36B`** en 520 semanas.
3. **Ausencia de franjas horarias/días y energía de artistas (`P0-03`, `P0-04`):** `ShowBookingDecision` no tiene día (`jueves`/`viernes`/`sabado`) ni restricciones de colisión de artista o local. Tampoco existe energía/fatiga para artistas ni exclusividad efectiva de rosters NPC frente a alta hostilidad.
4. **Inconsistencias de Fases 1–5 (`P1-02` a `P2-03`):** Desincronía entre `estimateShowRange`, `canBookShow` y `resolveShow` (perks de especialización y agotamiento), NPCs congelados en ciudades inactivas, cadenas narrativas no recurrentes y sin fallo en `step_back` etapa 1, `0` retiros de artistas en 520 semanas, percentil sesgado hacia arriba y bot `exploit_shows` que nunca reservaba un show por apuntar al `Arena Circunvalación` desde Semana 1.

**Nivel de preparación en `main` (`c1934fe`):** **No apto para balance definitivo** hasta cerrar los P0 y P1 documentados abajo. Todas las correcciones se implementan secuencialmente en la rama `test` manteniendo `main` intacto.

---

## B. Matriz de hallazgos

| ID | Prioridad | Fase / Sistema | Archivo y función | Clasificación | Descripción |
|---|---|---|---|---|---|
| **P0-01** | **P0** | Shows / Ecosistema | `src/engine/weeklyResolver.ts:984-1082`, `src/engine/showResolver.ts:518`, `src/engine/artistEcosystem.ts:98-132` | Bug comprobado / Exploit | Repetición ilimitada del mismo artista y local en la misma semana sin desgaste comercial; además `recordArtistShowImpact`, `hype` y `reputacion` se mutan dentro de `bookingsToRun.forEach`, haciendo que la 2ª y 3ª fecha vendan *más* que la 1ª. Todas comparten la semilla RNG `${venue.id}:luck`. |
| **P0-02** | **P0** | Shows / Economía | `src/engine/weeklyResolver.ts:1007,1068-1071`, `src/components/Win95MainWindow.tsx:1100-1103` | Bug comprobado / Exploit | Bypass de capital de trabajo (`upfrontCost`): la UI y el motor evalúan `whiteCash` contra cada fecha por separado. En `weeklyResolver`, el ingreso del Show #1 se acredita antes de chequear el Show #2 (`$2.5M` ejecutan `$7.3M` de inversión previa). |
| **P0-03** | **P0** | Shows / Agenda | `src/types/gameState.ts:241-247`, `src/engine/showResolver.ts:171-263` | Inconsistencia de diseño | No existe noción de día (`jueves`, `viernes`, `sabado`) ni turno. No se puede distinguir ni bloquear que un artista toque dos veces el mismo día o que dos artistas se superpongan en el mismo local la misma noche. |
| **P0-04** | **P0** | Ecosistema / NPC | `src/types/artist.ts`, `src/engine/showResolver.ts:171-263`, `src/engine/npcCompetition.ts:101-185` | Inconsistencia de diseño / Asimetría | Los artistas no tienen energía, descanso ni recuperación. El jugador puede contratar artistas exclusivos de un rival hostil 3 veces por semana a cachet base, mientras los NPC no reservan artistas reales ni afectan su energía/disponibilidad. |
| **P1-01** | **P1** | Economía / Locales | `src/engine/showResolver.ts:140-145,388,407`, `src/engine/weeklyResolver.ts` | Problema de balance | Local propio paga `0.22×` de alquiler, retiene `80%` taquilla y `100%` barra, `$0` de mantenimiento semanal y `0` desgaste de `condition` al ejecutar shows. Repago en `< 1` semana (`+$24.8M`/sem con 3 fechas). |
| **P1-02** | **P1** | Fase 2 / Giras y colabs | `src/engine/artistEcosystem.ts:7-22`, `src/engine/weeklyResolver.ts:545-672` | Problema de balance / UX | Gira regional siempre rentable (`0.40×` costo vs `0.52×–0.65×` bruto garantizado, sin riesgo ni varianza de plaza) y ciudad destino fija (`cities.find(c => c.id !== activeCityId)`). Colaboración sin cooldown (`+3 drawPower` ilimitado). |
| **P1-03** | **P1** | Fase 1 / Previsión | `src/engine/showResolver.ts:188-194,529-534`, `src/components/Win95MainWindow.tsx:1100-1128`, `src/engine/weeklyResolver.ts:1027-1037` | Bug comprobado | Desincronía previsión vs ejecución: `activeSpecPerk` no se pasa en `canBookShow`, `estimateShowRange` (costos) ni `FechaView`; `isExhausted` tampoco se pasa en `FechaView`. Además `sameCityShowsThisWeek` cuenta reservas que luego fallan por energía/plata. |
| **P1-04** | **P1** | Fases 2–3 / Contratos y UI | `src/engine/worldEngine.ts:134-155`, `src/engine/npcCompetition.ts:173`, `src/components/Win95MainWindow.tsx:130-198,250-259` | Bug comprobado / UX | Vencimiento de contratos omite artistas retirados; fichajes NPC nunca asignan `contractWeeksLeft` (bloqueo eterno). En Home faltan `queuedChips` y estados activos para `tour`, `collab`, `scout`, `ally`, `sabotage` y `mend`. |
| **P1-05** | **P1** | Fase 3 / Competencia NPC | `src/engine/worldEngine.ts:34`, `src/engine/npcCompetition.ts:106,141,159`, `src/engine/weeklyResolver.ts:940-973` | Inconsistencia de integración | Simulación NPC congelada en ciudades inactivas. `favoredGenre` queda opacado por `venue.preferredGenres[0]`. Objetivo `expand_venues` no tiene acción. `truceActive` se persiste pero nunca se lee. `allyOwnerId` no exige estar en la ciudad activa. |
| **P1-06** | **P1** | Fase 4 / Narrativa | `src/engine/narrativeChains.ts:199,304-336` | Bug comprobado | `step_back` en etapa 1 de `troubled_venue` no falla la cadena (el check está en `if (chain.stage >= 2)`). `existingTemplates` bloquea para siempre los 3 templates (`3` historias en `520` semanas). `let_grow` no tiene efecto persistente en el artista. |
| **P2-01** | **P2** | Fase 5 / Especializaciones | `src/engine/progression.ts:79-107`, `src/engine/economyConfig.ts:218`, `src/components/Win95MainWindow.tsx:1600-1621` | Inconsistencia / Código muerto | `DiarioView` solo muestra la especialización dominante sin las 3 barras ni bonus secundario al desarrollar otra rama. `LEGAL_AND_ARREST_CONFIG.accountantCleanMoneyFactor` (`0.75`) está definido pero no se usa. |
| **P2-02** | **P2** | Largo plazo (520s) | `src/engine/worldEngine.ts:187-197`, `src/engine/weeklyResolver.ts` | Riesgo / Progresión | En 520 semanas (10 años) hay `0` retiros reales (`desgaste` siempre cicla a `meseta` o `emergente`) y no hay generación de nuevas bandas después de la semana 36. `careerHistory` crece sin límite en saves largos. |
| **P2-03** | **P2** | Simulaciones / Métricas | `src/engine/botSimulator.ts:167-182`, `scripts/simulateBots.ts:7-12` | Bug comprobado | `exploit_shows` intenta siempre `Arena Circunvalación` (Esc. 7) desde Semana 1 y casi nunca logra reservar (`$5.67M`), ocultando el exploit real de `$606M`. `percentile()` usa `Math.floor((p/100)*len)` sin interpolación lineal (sesgo hacia arriba). |

### Detalle de evidencia y criterios de aceptación clave

- **P0-01 (Repetición + compounding + semilla):**
  - *Evidencia:* `weeklyResolver.ts:1066` llama `recordArtistShowImpact(artist, ...)` dentro del loop; `showResolver.ts:518` usa `deriveSeed(input.rngSeed, input.week, "${input.venue.id}:luck")`.
  - *Pasos para reproducir:* Estado Esc. 7 en Córdoba, `$2.5M` caja, enviar 3 reservas de `art_cba_la_banda_del_tunga` en `cba_patio_alberdi`.
  - *Consecuencia:* La asistencia sube `1,191 -> 1,238 -> 1,286` y la ganancia sube `+$1.93M -> +$2.13M -> +$2.32M` con idéntica suerte `0.912`.
  - *Recomendación / Criterio de aceptación:* Aplicar desgaste comercial por repetición reciente (intra-semana y 1–3 semanas previas, suavizado por *sold-out* y lealtad), diferir mutaciones de popularidad/hype/reputación al cierre del fin de semana y usar semilla única por slot. La 2ª fecha idéntica debe rendir significativamente menos que la 1ª y la 3ª quedar bloqueada.
- **P0-02 (Capital de trabajo acumulado):**
  - *Evidencia:* `canBookShow` recibe `state` sin `existingBookings` ni `committedCash`.
  - *Pasos para reproducir:* Con `$2.5M` (o `$1.5M` en local propio), encolar 3 fechas cuyo `upfrontCost` suma `$7.30M` (o `$3.74M`). Las 3 ejecutan.
  - *Consecuencia:* El jugador financia múltiples producciones simultáneas con ingresos futuros del mismo fin de semana.
  - *Criterio de aceptación:* `canBookShow` y el pre-filtro de `weeklyResolver` suman `upfrontCost` acumulado contra la caja previa al fin de semana.
- **P0-03 & P0-04 (Días, energía de artista y exclusividad NPC):**
  - *Evidencia:* `ShowBookingDecision` carece de `day`; `Artist` carece de `energy` y `recentShows`; `canBookShow` ignora `artist.rosterOwnerId`.
  - *Criterio de aceptación:* Slots `jueves`/`viernes`/`sabado` sin colisión mismo día (ni artista ni local), tope 2 shows/semana por artista, energía de artista con fatiga y recuperación semanal, y reglas simétricas para rosters NPC (bloqueo por hostilidad >= 65, exclusividad si el NPC ya reservó esa semana, fee `+20%` si no hay alianza).
- **P1-01 (Economía de locales propios):**
  - *Evidencia:* `showResolver.ts:141` (`0.22`), `388` (`0.8`), `407` (`1.0`).
  - *Criterio de aceptación:* Estructura fija semanal por tier con recargo multi-local, desgaste de `condition` por show, acción de mantenimiento y márgenes calibrados (`ticketShare 0.72`, `barShare 0.80`, `baseRentMult 0.38`) para que el bot real `exploit_shows` y `magnate_deuda` queden `< $35M` en 52 semanas con `0` soft-locks.
- **P1-06 (`step_back` y recurrencia narrativa):**
  - *Evidencia:* `narrativeChains.ts:330` solo evalúa `optionId === 'step_back'` cuando `chain.stage >= 2`, pero `step_back` solo existe en la etapa 1 (`narrativeChains.ts:143`).
  - *Criterio de aceptación:* Elegir `step_back` en etapa 1 marca `status = 'failed'`, degrada levemente el local y deja registro; templates pueden recurrir tras 26 semanas.
- **P2-03 (Bot real y percentil):**
  - *Criterio de aceptación:* `exploit_shows` busca el par `(local, artista)` más rentable y llena todos los slots permitidos; `percentile()` usa interpolación lineal estándar.

---

## C. Auditoría específica del sistema de shows

Condiciones de prueba reproducidas sobre `main` (`c1934fe`): **Escalafón 7**, Córdoba, `hype 55`, `reputacion 65`, `energy 100`.
Locales: `Club San Vicente` (650p, small), `Patio de Alberdi` (1350p, medium, `$6.4M`), `Arena Circunvalación` (5500p, large).
Artistas: `La Banda del Tunga` (draw 78, cachet `$680k`), `Santi & La 22` (draw 86, cachet `$1.25M`), `La Docta Sinfónica` (draw 80, cachet `$980k`).

### Escenarios A–F y comparación económica 1–5 (Baseline `main`)

| Escenario | Configuración | Caja inicial / Upfront total | Shows ejecutados | Asistencia por fecha (Total) | Suerte (`luck`) | Bruto productor | Costos totales | Neto total | Pop. Córdoba `a1` | Energía jugador tras recup. |
|---|---|---:|---:|---|---:|---:|---:|---:|---|---:|
| **1 (Base)** | 1× Tunga @ Patio (alq.) | `$3.0M` / `$2.43M` | 1 | `1,330` (`1,330`) | `0.912` | `$5,327,980` | `$2,824,500` | **`+$2,503,480`** | `77 -> 84` | 100 |
| **2 / Esc. A** | 2× Tunga @ Patio (alq.) | `$3.0M` / `$4.87M` | 2 | `1,261`, `1,310` (`2,571`) | `0.912`, `0.912` | `$10,291,290` | `$5,649,000` | **`+$4,642,290`** | `77 -> 91` | 90 |
| **3 / Esc. B** | 3× Tunga @ Patio (alq.) | **`$2.5M` / `$7.30M`** | 3 | `1,191`, `1,238`, `1,286` (`3,715`) | `0.912` ×3 | `$14,858,139` | `$8,473,500` | **`+$6,384,639`** | `77 -> 98` | 50 |
| **3b / Esc. B (propio)** | 3× Tunga @ Patio (propio) | **`$1.5M` / `$3.74M`** | 3 | `1,191`, `1,238`, `1,286` (`3,715`) | `0.912` ×3 | `$29,724,922` | `$4,910,850` | **`+$24,814,072`** | `77 -> 98` | 50 |
| **4 / Esc. C** | 3× Tunga @ 3 locales (S/M/L) | `$10.0M` / `$12.26M` | 3 | `650`, `1,238`, `1,613` (`3,501`) | `1.198`, `0.912`, `1.090` | `$16,990,857` | `$13,432,500` | **`+$3,558,357`** | `77 -> 93` | 50 |
| **Esc. D / E** | Días consecutivos / mismo día | Sin campo `day` | — | Indistinguible del Esc. A/B | — | — | — | — | — | — |
| **5 / Esc. F** | 3 artistas dif. @ Patio (propio) | `$3.0M` / `$4.16M` | 3 | `1,191`, `1,350`, `1,064` (`3,605`) | `0.912` ×3 | `$28,787,492` | `$5,764,350` | **`+$23,023,142`** | `77 -> 84` | 50 |

> **Observación crítica de diseño:** Limitar ciegamente a "1 show por semana" resolvería el exploit a costa de matar la gestión táctica (segunda función por entradas agotadas o rotación entre plazas). La solución correcta combina:
> 1. **Días de fin de semana** (`jueves`, `viernes`, `sabado`) sin superposición física de artista ni local.
> 2. **Energía y fatiga del artista** (tope práctico de 2 fechas/semana y descanso necesario).
> 3. **Canibalización comercial sensible al contexto** (más dura si se repite en el mismo local/ciudad y misma semana; atenuada si la fecha anterior agotó localidades, por alta `fanLoyalty` o si el artista está en etapa `emergente`).
> 4. **Validación acumulada de capital de trabajo** antes de ejecutar el fin de semana.

---

## D. Matriz de coherencia (entre capas en `main` `c1934fe`)

| Regla | Reserva (UI `FechaView`) | Validación (`canBookShow`) | Previsión (`estimateShowRange`) | Ejecución (`resolveShow`/`weeklyResolver`) | Liquidación | Mundo (`worldEngine`) |
|---|---|---|---|---|---|---|
| Día / colisión mismo local o artista | No existe | No existe | No existe | No existe | — | No aplica |
| Capital de trabajo acumulado | Chequea fecha suelta vs `whiteCash` | Chequea fecha suelta | Muestra `upfrontCost` suelto | Se autofinancia con ingresos del Show #1 | Acredita y debita dentro del loop | — |
| Desgaste por repetición comercial | No | No | No | No (solo `sameCityShowsThisWeek * 5%` plano) | — | No rastrea `recentShows` |
| Energía / fatiga del artista | No | No | No | No | — | No recupera ni descuenta |
| Exclusividad roster NPC | No avisa | No bloquea ni cobra fee | No aplica fee | No bloquea ni cobra fee | — | NPC no asigna `contractWeeksLeft` |
| Perk `Magnate` / `Ídolo` / `Titiritero` | — | **No aplicado** | **No en costos** | **Sí aplicado** | Sí | — |
| Agotamiento del jugador (`isExhausted`) | — | No | **No pasado por UI** | Sí (`< 20` -> `0.9x`) | — | Recupera al final |
| Mantenimiento local propio | — | — | — | Sin desgaste de `condition` | `$0` upkeep semanal | — |
| Semilla RNG multi-show | — | — | — | Colisiona por `${venue.id}:luck` | — | — |

---

## E. Plan de correcciones recomendado (ordenado por riesgo)

### Imprescindibles (implementados en rama `test`)
1. **Riesgo de exploit — Integridad de programación (P0-01, P0-02, P0-03):** Franjas `jueves`/`viernes`/`sabado`, bloqueo de colisiones mismo día, tope 2 shows/semana por artista, validación acumulada de capital de trabajo previa al fin de semana, canibalización por repetición reciente, mutaciones diferidas post-weekend y semilla RNG por slot.
2. **Riesgo de asimetría — Energía de artistas y paridad NPC (P0-04, P1-04, P1-05):** Energía/fatiga/recuperación de artistas, bloqueo/fee por roster rival hostil o fecha exclusiva NPC, expiración de treguas y contratos (jugador, NPC y retirados), simulación NPC en las 4 ciudades, `favoredGenre`, `expand_venues` y `allyOwnerId` en ciudad activa.
3. **Impacto en balance — Economía de locales propios, giras y colabs (P1-01, P1-02):** `ownedVenueWeeklyUpkeepByTier`, desgaste de `condition` + mantenimiento, márgenes ajustados de local propio, varianza real en giras regionales + selector de ciudad, cooldown en colaboraciones y `queuedChips` faltantes en Home.
4. **Coherencia y progresión — Fases 1, 4, 5 y 520 semanas (P1-03, P1-06, P2-01, P2-02, P2-03):** Sincronizar perks (incluyendo secundario ≥ 75) e `isExhausted` entre UI/validación/previsión/ejecución, corregir `step_back` en `troubled_venue`, recurrencia de cadenas narrativas, retiros reales + renovación generacional de bandas, límite de `careerHistory`, interpolación lineal de percentiles y bot `exploit_shows` real.

### Mejoras futuras (fuera de este ciclo)
- Sistema de sub-eventos o teloneros dentro de una misma noche.
- Negociación dinámica de duración/porcentaje de contratos de artistas.
- Gráficos históricos de patrimonio y popularidad en `BotsLabView`.
- Expansión a más ciudades con eventos exclusivos propios y calendarios de festivales anuales.

---

## F. Estado de pruebas (Baseline en `main` `c1934fe`)

- `npm run typecheck`: OK
- `npm run lint`: OK
- `npm test`: **12 archivos / 39 tests pasando** (`6.36s`; `economyGuardrails` tardó `5093ms`).
- **Simulaciones en `main` (`c1934fe`):**

| Perfil | 52 sem. (50 sem.) prom / p50 / p90 | 260 sem. (20 sem.) prom / p50 / p90 | 520 sem. (15 sem.) prom / p50 / p90 | Soft-locks |
|---|---:|---:|---:|---:|
| `conservador` | `$7.69M / $8.05M / $9.77M` (esc 3.12) | `$109.69M / $109.95M / $113.09M` (esc 4.00) | `$249.59M / $248.98M / $253.95M` (esc 4.00) | `0` |
| `agresivo_calle` | `$2.65M / $2.55M / $3.75M` (esc 1.02) | `$10.09M / $10.78M / $12.37M` (esc 1.00) | `$18.71M / $19.19M / $21.98M` (esc 1.00) | `0` |
| `magnate_deuda` | `$29.90M / $30.02M / $33.61M` (esc 7.98) | `$261.66M / $260.88M / $273.81M` (esc 9.00) | `$581.78M / $582.74M / $606.15M` (esc 9.00) | `0` |
| `exploit_shows` *(roto)* | `$5.67M / $5.64M / $6.48M` (esc 1.12) | `$24.71M / $24.28M / $31.40M` (esc 1.10) | `$49.84M / $47.71M / $60.86M` (esc 1.13) | `0` |
| `caida_y_recuperacion` | `$3.87M / $3.86M / $4.16M` (esc 2.00) | `$28.76M / $28.96M / $30.01M` (esc 2.00) | `$60.14M / $60.44M / $62.42M` (esc 2.00) | `0` |
| **Bot real repetición** | **`$606.03M`** (esc 10, 11 locales) | **`$5,833.74M`** (esc 10) | **`$13,358.92M`** (esc 10, 0 retiros, 3 cadenas) | `0` |

### Escenarios que no estaban cubiertos por tests en `main`
- Repetición del mismo artista en el mismo local (2× y 3× en una semana).
- Validación acumulada de capital de trabajo (`upfrontCost`) para múltiples reservas.
- Colisión de reservas en el mismo día (artista o local).
- Fatiga/energía y exclusividad de artistas pertenecientes a rosters NPC.
- Desgaste, mantenimiento y costo fijo de locales propios.
- Varianza económica de giras regionales y cooldown de colaboraciones.
- Cierre fallido (`step_back`) y recurrencia de cadenas narrativas.
- Retiros reales y renovación generacional en horizontes de 260–520 semanas.

---

## G. Verificación post-corrección en rama `test`

Todas las correcciones P0, P1 y P2 se implementaron de forma secuencial e incremental en la rama **`test`**, dejando **`main` intacto en `c1934fe`**. Durante la calibración del bot real `exploit_shows` se detectaron y resolvieron dos hallazgos adicionales:

- **P1-01b (Bypass de Escalafón inmobiliario):** `purchaseVenueId` y `purchaseLotId` no validaban `minEscalafon`, permitiendo comprar locales `medium`/`large` temprano para saltear el gate de progresión. Se agregó validación en motor y UI (`BarraView` y `CordobaMapView`), además de liquidación de emergencia (`65%` del valor) si `whiteCash < -$1.2M` para impedir soft-locks por estructura fija.
- **P1-02b (Desfasaje `drawPower` vs `cachet` y escala de operaciones/borderó):** Al subir `drawPower` dinámicamente, algunos artistas quedaban con cachets subvaluados y vendían `1,600` entradas con margen desproporcionado. Se agregó `syncArtistCachetWithDraw()` en transiciones dinámicas (sin alterar el catálogo inicial de Semana 1) y costos operativos variables + borderó progresivo sobre escala micro (`> 220` asistentes / `> $550k` bruto).

### Comparación post-corrección — Escenarios A–F (`test`)

| Escenario | Antes (`main` `c1934fe`) | Después (`test`) | Resultado |
|---|---|---|---|
| **1 (Base: 1× Tunga @ Patio alq.)** | `1,330`p, `+$2,503,480`, `luck 0.912` | `1,330`p, `-$1,229,970` (con fee externo +20% y borderó), energía Tunga `100 -> 58` | Coherente con artista ajeno de alto caché |
| **Esc. A (2× Tunga @ Patio alq.)** | `1,261 -> 1,310`p (**subía**), `+$4.64M` | `#1: 1,261`p (`rep 0%`) -> `#2: 675`p (**`rep -42%`**), `luck 0.912 / 0.816` | Canibalización y semillas independientes |
| **Esc. B (3× Tunga @ Patio alq., `$2.65M`)** | 3 ejecutadas con `$2.5M` (`+$6.38M`) | **1 ejecutada**; `#2` y `#3` bloqueadas (*Capital de trabajo insuficiente: `$5.02M`*) | Sin bypass de liquidez |
| **Esc. B (Owned Patio, `$1.5M`)** | 3 ejecutadas (`+$24.81M` en 1 sem.) | **0 ejecutadas** (*requiere `$1.87M` de inversión previa*) | Sin autofinanciamiento |
| **Esc. B (Owned Patio, `$10M`)** | 3 ejecutadas (`+$24.81M`) | **2 ejecutadas** (`#1 +$321k`, `#2 -$500k` por `-42%`); `#3` bloqueada (*máx. 2/sem.*) | Repetir sin criterio pierde plata |
| **Esc. C (3× Tunga @ 3 locales)** | 3 ejecutadas (`3,501`p) | **2 ejecutadas** (`#1 650/650`, `#2 960/1350`, `rep -19%` atenuado por *sold-out*); `#3` bloqueada | *Sold-out* atenúa desgaste |
| **Esc. F (3 artistas dif. @ Patio propio)** | 3 sin día ni colisión, `luck 0.912` ×3 | **3 ejecutadas** (`viernes`, `sabado`, `jueves`), `luck 0.912 / 0.816 / 1.236` | Rotación sana permitida |

### Simulaciones post-corrección en rama `test` (percentiles con interpolación lineal)

| Perfil | 52 sem. (50 sem.) prom / p10 / p50 / p90 | 260 sem. (20 sem.) prom / p10 / p50 / p90 | 520 sem. (15 sem.) prom / p10 / p50 / p90 | Soft-locks |
|---|---:|---:|---:|---:|
| `conservador` | `$7.60M / $5.27M / $7.98M / $9.64M` (esc 3.48) | `$108.63M / $106.13M / $108.14M / $112.20M` (esc 4.00) | `$245.66M / $242.17M / $245.84M / $249.62M` (esc 4.00) | `0` |
| `agresivo_calle` | `$2.58M / $1.36M / $2.41M / $3.66M` (esc 1.02) | `$9.94M / $6.97M / $10.05M / $12.15M` (esc 1.05) | `$18.32M / $13.87M / $18.22M / $20.96M` (esc 1.07) | `0` |
| `magnate_deuda` | `$27.13M / $21.73M / $28.34M / $32.16M` (esc 7.80) | `$237.14M / $223.90M / $236.79M / $250.78M` (esc 9.00) | `$506.43M / $483.51M / $506.43M / $527.95M` (esc 9.00) | `0` |
| `exploit_shows` *(real)* | **`$21.74M`** `/ $19.79M / $21.81M / $23.62M` (esc 8.38) | **`$238.54M`** `/ $228.18M / $238.64M / $249.75M` (esc 10.00) | **`$511.16M`** `/ $491.43M / $508.40M / $536.96M` (esc 10.00) | `0` |
| `caida_y_recuperacion` | `$3.81M / $3.61M / $3.77M / $4.07M` (esc 2.00) | `$27.98M / $26.91M / $27.70M / $29.54M` (esc 2.00) | `$57.96M / $54.92M / $57.35M / $61.59M` (esc 2.00) | `0` |

- **Renovación a 520 semanas (seed `1001`):** `73` artistas totales (**`52` retirados**, **`41` bandas generacionales creadas**), **`39` cadenas narrativas** (vs `3` en `main`), `careerHistory` acotado (`41 <= 120`).
- **Verificación de calidad en `test`:** `npm run typecheck` OK, `npm run lint` OK, `npm test` **14 archivos / 52 tests pasando** (`9.11s`), `npm run build:app` OK (`dist/assets/index-CeIV-P7E.js`).
- **Commits secuenciales en `test`:**
  1. `ec5223c` — `docs(audit): add full Phase 1-5 and show-system technical audit report`
  2. `bd18bc3` — `fix(shows): enforce weekend day slots, cumulative working capital, and repeat cannibalization`
  3. `255479d` — `feat(parity): add schema v6, artist energy/fatigue, rival roster exclusivity, and multi-city NPC simulation`
  4. `523c941` — `feat(economy): add owned-venue upkeep/wear, tour variance, collab cooldown, and home UI chips`
  5. `092d8ea` — `feat(integration): sync Phase 5 perks, fix narrative chain fail/recurrence, renew 520w scene, and calibrate show scaling`
  6. *(build/docs commit)* — `build(app): compile frontend bundle and append post-fix verification metrics on test`

