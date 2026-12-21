# GDD - El Rey de la Noche (v3.4 - Auditoría Aplicada & MVP Jugable)

## 1. Visión General y Posicionamiento
- **Título:** El Rey de la Noche
- **Género:** Simulador de gestión / Tycoon narrativo con progresión RPG y subtexto mafioso (inspirado en *Pizza Tycoon* + *Game Dev Tycoon*).
- **Plataformas objetivo:** Android e iOS (empaquetado con Capacitor) + build web para iteración rápida.
- **Stack técnico:** React 19 + TypeScript (strict) + Vite 6 + Tailwind CSS v4 + Zustand 5 (persistencia local mediante `storageAdapter` listo para Capacitor Preferences) + JSON de datos.
- **Dirección visual:** Estética retro de fines de los 90s / principios de los 2000s estilo *Pizza Tycoon* (ventanas con bordes definidos, mapas clickeables, boletín editorial, sin D-pad virtual).
- **Tono:** Humor ácido, identidad regional creíble y consecuencias reales (económicas, reputacionales, legales y de rivalidad).

## 2. Reglas de Auditoría v3.1 / v3.4 Incorporadas
- **Versionado y determinismo:** `GameState` incluye `schemaVersion`, `rngSeed` y migraciones puras (`src/engine/migrations.ts`). Toda resolución semanal (`resolveWeek`) es determinista dado `(state, decisions)` y registra `transactionLog` con origen, destino, categoría, semana, caja y causa.
- **Separación de riesgos (sin cascada implícita):**
  - `playerHeat`: exposición policial/judicial del personaje.
  - `venue.heat` (`venueHeat`): conflictividad, denuncias y presión sobre el local.
  - `owner.legalTrouble`: vulnerabilidad administrativa/penal del dueño NPC.
  - `owner.rivalHostility`: fricción competitiva (habilita sabotajes, denuncias o ajustes de cuentas; no castiga stats por sí sola).
- **Especializaciones combinables:** `Magnate`, `Ídolo` y `Titiritero` son medidores/capacidades acumulables con costos de oportunidad (energía, agenda, capital), nunca clases excluyentes.
- **Resolución de fecha:** `convocatoria` (acotada por capacidad y afinidad musical/barrio) se separa de `rentabilidad` (taquilla + barra - costos - deuda). En v1.0 se aplica un único multiplicador de suerte uniforme `[0.80, 1.25]` por fecha.
- **Derrota reversible y recuperación:** La prisión o el embargo degradan activos y control (respetando `frontmanProtectionThreshold`), pero conservan estudios, experiencia, `calle >= 10` y rutas mínimas de rebusque (`workBaseShift` + `legal_hustle`) para evitar bloqueos.
- **Sucesión con fricción:** Requiere historial de vínculos/presencia, compite contra aspirantes NPC y hereda pasivos o conflictos del venue.
- **Alcance v1.0:** Córdoba con mayor densidad operativa (4 dueños, 10 locales, 4 lotes); Tucumán, Santiago del Estero y Morón con datos iniciales y simulación sintética persistente; `worldEngine` acotado a 3–6 titulares relevantes en `weeklyDigest`.

## 3. Respuestas Cerradas a las 8 Decisiones Pendientes
1. **Persistencia y continuidad tras caída:** Se conservan los estudios completados/en curso, el historial de carrera, el piso de `calle` residual (mínimo 10) y los vínculos/contactos de mayor lealtad. Se pierden (o embargan) la caja en disputa, concesiones de barras, locales con mayor `heat` o habilitación revocada y contratos impagos.
2. **Game over y derrota (con Hard Game Over por traición/ajuste de cuentas):**
   - **Sin game over económico:** No existe *game over* por quiebra o prisión; siempre queda habilitado el piso de rebusque (trabajos base y *extra gigs* legales/grises de bajo costo).
   - **Único Hard Game Over (`isDead: true`, `deathReason: 'hit_rival'`):** Si convergen simultáneamente: (a) odio crítico (`rivalHostility >= 85` en al menos un rival), (b) racha de mala suerte en el venue principal (`badLuckStreakMainVenue >= 3` semanas consecutivas con `luckFactor < 1.0`) y (c) lealtad rota (`rightHandLoyalty < 30`). Antes de ejecutar el atentado, se dispara una **advertencia previa** (`ambushWarningActive = true`) dando 1 semana para reaccionar (`reinforce_security`, `pact` o `flee_city`). Si se ignora o falla la tirada de escape, ocurre el *Hard Game Over*.
3. **Autonomía NPC:** Cada dueño/productor NPC ejecuta como máximo 1–2 acciones semanales acotadas por su caja, `heat` y `legalTrouble` (mantenimiento de locales, multas municipales o presión competitiva).
4. **Resolución de fechas (suerte):** En v1.0 se usa un único multiplicador de suerte uniforme `[0.80, 1.25]` por fecha (sembrado por `rngSeed`, `week` y `venueId`) aplicado a la convocatoria neta antes de calcular taquilla, barra y costos.
5. **Progresión y escalafones (1–9 local, 10 nacional):** Cada escalafón exige cumplir al menos 2 de 3 umbrales según el perfil dominante (patrimonio/venues, `reputacion`/`hype`, o `calle`/red operativa). El poder total se mide como índice ponderado de los 3 caminos acumulables (`Magnate * 0.40 + Ídolo * 0.35 + Titiritero * 0.25`).
6. **Tiempo y escala:** 1 semana = 1 turno, 4 semanas = 1 mes, 52 semanas = 1 año. Los artistas NPC tienen ciclos de vida por temporadas (`emergente`, `pico`, `meseta`, `desgaste`, `retirado`).
7. **Expansión de ciudades:** Las nuevas plazas se incorporan mediante migraciones versionadas de `schemaVersion` que inyectan su ficha en `cities.json` y sus entidades base sin alterar partidas activas.
8. **Monetización:** Modelo *premium* / compra única con demo jugable (ej. Córdoba + ciclo inicial) y expansiones temáticas posteriores (nuevas ciudades/circuitos), evitando *pay-to-win*.

## 4. Plazas, Barrios y Escalabilidad
- **Ciudades iniciales (4):** Córdoba, Tucumán, Santiago del Estero y Morón.
- **Escalabilidad:** `cities.json` gobierna `economia`, `estacionalidad`, `gustos_musicales`, `ui` y `eventos_exclusivos`.
- **Geografía real por barrios:** Cada venue tiene `neighborhood`, `priceMultiplier`, `neighborFriction` y `heat`.

## 5. Pirámide de Progresión (9 Locales + Nivel 10 Nacional)
- **Etapa 1 — El Rebusque (1–3):** RRPP / Barra Inicial, Plomo & Seguridad, Encargado de Turno.
- **Etapa 2 — Operador Local (4–6):** Concesionario de Barra, Productor Chico, Padrino de Plaza.
- **Etapa 3 — Cúpula Local (7–9):** Capo de Circuito, Magnate Municipal, Rey de la Ciudad.
- **Etapa 4 — El Salto Nacional (10):** Mega Productor Nacional.

## 6. Mapa de Módulos (v3.4)
- `src/types/`: contratos estrictos (`artist`, `city`, `gameState`, `gig`, `owner`, `venue`).
- `src/data/`: `cities.json` (4 plazas, 8 eventos), `venues_npc.json` (multi-ciudad), `extra_gigs.json` (10 gigs en 5 categorías), `artists.json` (12 artistas).
- `src/engine/`: `rng`, `economyConfig` (fuente única canónica), `dataLoader`, `showResolver`, `riskResolver`, `worldEngine`, `progression`, `initialState`, `migrations`, `weeklyResolver`.
- `src/store/`: `storageAdapter` (listo para Capacitor) + `useGameStore` (Zustand con persistencia).
- `src/components/`: HUD superior, mapa clickeable, planificador semanal, boletín/plazas, rivales/estudios, libro contable responsive y modales nativos `<dialog>`.
- `docs/AUDIT_STARTER_V3.3.md`: detalle completo de correcciones y balance aplicado desde el starter v3.3.
