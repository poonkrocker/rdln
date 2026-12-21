# Auditoría Técnica del Starter Pack v3.3 (`el-rey-de-la-noche-starter-v3.3.zip`)

Este documento detalla los hallazgos encontrados al revisar en profundidad el ZIP inicial y las mejoras aplicadas para construir el repositorio `poonkrocker/rdln` (v0.1.0 / GDD v3.4).

## 1. Hallazgos de Tipado y Contratos de Datos

| # | Archivo original | Problema detectado | Solución aplicada |
|---|---|---|---|
| 1 | `src/types/city.ts` | `eventos_exclusivos: unknown[]` impedía validar estructura de eventos, requisitos y efectos. | Se definieron `EventStatEffect`, `EventRequirement`, `CityEventOption` y `CityExclusiveEvent` con tipado estricto. |
| 2 | `src/types/owner.ts` | Faltaban `cash`, `heat`, `rivalHostility` (indispensables para autonomía NPC y el *Hard Game Over* del GDD §3.2). `archetype` era `string`. | Se agregó `OwnerArchetype` (union type) y se añadieron `cash`, `heat`, `rivalHostility` y `bio` opcional. |
| 3 | `src/types/venue.ts` | En `AvailableLot`, `cityId` era opcional y usaba `neighborHeat` mientras `Venue` usaba `neighborFriction` (0–1) y `heat` (0–100). | `cityId` ahora es obligatorio; se unificó `neighborFriction` (0–1) + `heat` (0–100) para convertir lotes a locales sin pérdida de datos. |
| 4 | `src/types/gig.ts` y `extra_gigs.json` | `deltas: Record<string, number>` usaba la clave `"heat"` en lugar de `"playerHeat"`, mezclando riesgos que el GDD pide separar. No existía categoría legal de piso de recuperación. | Se agregó `'legal_hustle'` a `ExtraGigCategory` y se creó `GigDeltas` tipado con `playerHeat`. |
| 5 | `src/data/extra_gigs.json` vs `economyConfig.ts` | Duplicación de reglas de allanamiento/prisión (`heatThresholdForRaid`, `baseArrestChanceAtThreshold`, etc.) en dos lugares distintos. | `src/engine/economyConfig.ts` quedó como **única fuente canónica** (`LEGAL_AND_ARREST_CONFIG`). Se limpió `extra_gigs.json`. |
| 6 | `src/data/venues_npc.json` | Los registros de Córdoba no traían `cityId` explícito y faltaban datos iniciales para Tucumán, Santiago del Estero y Morón. | Se migró a `{ cities: [...] }` con `cityId` en cada entidad, conservando todos los datos de Córdoba e incorporando NPCs, locales y lotes base para las otras 3 plazas. |
| 7 | `src/data/cities.json` | Solo Córdoba tenía 1 evento exclusivo; Tucumán, Santiago del Estero y Morón tenían `[]`. | Se completaron 2 eventos exclusivos con sabor regional por cada ciudad (8 eventos en total). |
| 8 | Faltante de artistas | El GDD §3.6 exige ciclos de vida de artistas NPC, pero no existían tipos ni JSON de artistas. | Se crearon `src/types/artist.ts` y `src/data/artists.json` con 12 artistas ficticios cubriendo los 7 géneros y 4 plazas. |
| 9 | `src/types/gameState.ts` | `GameState` solo traía un esqueleto mínimo sin finanzas, progresión, riesgos separados, log contable ni entidades del mundo. | Se completó el esquema v1 completo junto con `WeeklyDecisions`, `ShowReport`, `WeeklyHeadline`, `TransactionEntry`, `StudyCourse` y `AmbushResponse`. |

## 2. Hallazgos de Arquitectura y Balance

1. **Infraestructura faltante:** El ZIP no incluía `package.json`, `tsconfig.json`, `vite.config.ts`, `eslint.config.js`, `.gitignore`, tests ni CI. Todo fue creado y verificado.
2. **Simulador de bots desconectado (`scripts/simulateBots.ts`):** El script original simulaba fórmulas paralelas simplificadas en lugar de ejecutar el motor real. Ahora ejecuta `createInitialGameState` + `resolveWeek` + `resolveEventChoice` en 50 semillas × 52 semanas por perfil.
3. **Exploits económicos detectados y corregidos al simular con el motor real:**
   - **Concesión de barra desbalanceada:** En el starter, una barra financiada con deuda generaba un retorno inmediato desproporcionado. Se ajustó `CONCESSION_CONFIG` (`acquisitionCost: 850_000`, `weeklyOverhead: 300_000`, `shareRatio: 0.20`) para un repago realista de ~6–8 semanas.
   - **Inflación de reputación/hype por volanteo y turno base:** Repetir `gig_legal_volanteo` y `workBaseShift` disparaba la reputación a 100 en ~20 semanas y promovía al bot `conservador` al escalafón 8 sin locales propios. Se topeó la ganancia de reputación/hype de tareas de entrada (`35/38/28`), se agregó decaimiento natural de `hype` sin fechas producidas y se exigió huella operativa real (`barConcessions` / `ownedVenueIds`) para `networkOk` desde escalafón 5.
   - **Margen irreal en shows alquilados:** Producir en local ajeno se quedaba con el 100% de la barra y la taquilla. Se modeló un split realista (`ticketShare`: `0.62` alquilado vs `0.85` propio; `barShare`: `0.25` alquilado vs `1.0` propio), haciendo que comprar locales propios tenga impacto económico real.
   - **Escala de sueldos base:** Se suavizó `wageByEscalafon` (de `$145k` en esc. 1 a `$1.85M` en esc. 10, en vez de `$6.5M`).
4. **Hard Game Over y Advertencia Previa:** Se implementó literalmente la regla GDD §3.2 (`rivalHostility >= 85` + `badLuckStreakMainVenue >= 3` + `rightHandLoyalty < 30`) con 1 semana de advertencia previa (`ambushWarningActive`) y 3 vías activas de salvación (`reinforce_security`, `pact`, `flee_city`).
5. **Bug de import en `weeklyResolver.ts` detectado durante verificación:** `rollLuckFactor` se estaba importando desde `./rng` (que espera tupla) en vez de `./economyConfig` (que acepta `EconomyConfig`). Corregido de inmediato y cubierto por tests.

## 3. Estado Verificado con el Motor Real (50 semillas × 52 semanas)

- **`conservador`**: Patrimonio promedio `$19.068.668` | Escalafón `3.00` | Arrestos `0.00` | Soft-locks `0/50`
- **`agresivo_calle`**: Patrimonio promedio `-$319.565` | Escalafón `1.00` | Arrestos `6.06` | Soft-locks `0/50`
- **`magnate_deuda`**: Patrimonio promedio `$156.703.639` | Escalafón `10.00` | Arrestos `0.00` | Soft-locks `0/50`
- **`caida_y_recuperacion`**: Patrimonio promedio `$2.859.348` | Escalafón `1.00` | Arrestos `2.64` | Soft-locks `0/50`
