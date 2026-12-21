# El Rey de la Noche (`rdln`)

Simulador de gestión / tycoon narrativo de la noche argentina con progresión RPG, humor ácido, consecuencias reales y estética retro de fines de los 90s / principios de los 2000s (estilo *Pizza Tycoon*).

## Stack técnico

- **Frontend:** React 19 + TypeScript (strict) + Vite 6 + Tailwind CSS v4
- **Estado y persistencia:** Zustand 5 con `storageAdapter` listo para `@capacitor/preferences`
- **Motor:** 100% puro y determinista (`src/engine/`) con PRNG Mulberry32 + FNV-1a seed derivation
- **Calidad:** Vitest, ESLint (flat config), TypeScript strict (`noUncheckedIndexedAccess`), GitHub Actions CI
- **Mobile roadmap:** empaquetado Android / iOS con Capacitor

## Comandos rápidos

```bash
npm install         # Instalar dependencias
npm run dev         # Levantar entorno web local (Vite)
npm run typecheck   # Verificar tipos estrictos de TypeScript
npm run lint        # Correr ESLint
npm test            # Correr tests unitarios e integración (Vitest)
npm run sim:bots    # Simular 4 perfiles de bot x 50 semillas x 52 semanas
npm run build       # Compilar bundle de producción
```

## Estructura del repositorio

```text
├── docs/
│   └── AUDIT_STARTER_V3.3.md   # Auditoría técnica y rebalance desde starter v3.3
├── scripts/
│   └── simulateBots.ts         # Simulación real de economía con 4 estrategias
├── src/
│   ├── components/             # Interfaz retro tycoon (HUD, mapa, agenda, boletín, rivales, libro, modales)
│   ├── data/                   # cities.json, venues_npc.json, extra_gigs.json, artists.json
│   ├── engine/                 # Motor determinista puro (sin Math.random ni Date.now)
│   ├── store/                  # Zustand + adaptador de almacenamiento Capacitor-ready
│   ├── types/                  # Contratos de dominio en TypeScript estricto
│   ├── utils/                  # Formateo ARS y etiquetas en español argentino
│   ├── App.tsx
│   ├── index.css
│   └── main.tsx
├── tests/                      # Suites Vitest (datos, determinismo, shows, riesgos/game over, migraciones)
├── GDD.md                      # Game Design Document v3.4
└── package.json
```

## Mecánicas implementadas (MVP v0.1.0)

- **4 plazas argentinas:** Córdoba (principal), Tucumán, Santiago del Estero y Morón, con eventos exclusivos regionales y pulso sintético persistente.
- **Separación estricta de riesgos:** `playerHeat`, `venue.heat`, `owner.legalTrouble` y `owner.rivalHostility`.
- **Producción de fechas:** `convocatoria` separada de `rentabilidad` (taquilla + barra − alquiler − seguridad − cachet) con multiplicador de suerte uniforme `[0.80, 1.25]`.
- **Piso de recuperación (anti-soft-lock):** `workBaseShift` + 2 `legal_hustle` gigs garantizan recuperación tras quiebra o prisión; estudios y `calle >= 10` se conservan siempre.
- **Único Hard Game Over (`hit_rival`):** solo si convergen `rivalHostility >= 85`, `badLuckStreakMainVenue >= 3` y `rightHandLoyalty < 30`, con **1 semana de advertencia previa** (`ambushWarningActive`) para reforzar seguridad, pactar o salir de la ciudad.
- **Libro contable auditable:** cada movimiento económico se registra en `transactionLog` con semana, categoría, caja (`white`/`black`), monto y causa.

## Simulación de bots (`npm run sim:bots`)

Resultados actuales sobre el motor real (50 semillas × 52 semanas):

| Perfil | Patrimonio prom. | Máximo | Escalafón prom. | Arrestos prom. | Soft-locks |
|---|---:|---:|---:|---:|---:|
| `conservador` | $6.433.548 | $11.063.097 | 3.08 | 0.00 | 0/50 |
| `agresivo_calle` | $2.690.822 | $4.223.803 | 1.00 | 3.44 | 0/50 |
| `magnate_deuda` | $27.661.080 | $33.864.649 | 7.82 | 0.00 | 0/50 |
| `exploit_shows` | $5.567.407 | $6.190.305 | 1.00 | 0.00 | 0/50 |
| `caida_y_recuperacion` | $3.925.166 | $4.210.119 | 2.00 | 2.58 | 0/50 |

### Cómo correr las pruebas con bots
1. **En la web online:** abrí `https://pizzalog.net/elrey/app/`, tocá el ícono de matraz (Laboratorio) arriba a la derecha de la escena, elegí 10/20/50 semillas y tocá **Correr simulación »**.
2. **En tu terminal local:** `npm run sim:bots` (falla con código `1` si aparece algún soft-lock).
3. **En GitHub Actions:** el workflow [`.github/workflows/ci.yml`](.github/workflows/ci.yml) ejecuta `npm run sim:bots` automáticamente en cada push o PR a `main`.

## Despliegue en Ferozo (`pizzalog.net/elrey/app/`)

El build compilado se publica en la subcarpeta `app/` con rutas relativas (`base: './'`):

- Entrando a `https://pizzalog.net/elrey/` el [`.htaccess`](.htaccess) raíz redirige automáticamente a `https://pizzalog.net/elrey/app/` y bloquea el acceso directo a código fuente y archivos ocultos.
- `npm run build:app` compila `dist/` y lo copia a `app/` conservando `app/.htaccess`.
- El workflow [`.github/workflows/build-app.yml`](.github/workflows/build-app.yml) recompila y publica `app/` automáticamente en cada push a `main` que toque el frontend.

## Próximos pasos (Mobile / Capacitor)

1. `npm install @capacitor/core @capacitor/cli @capacitor/preferences`
2. `npx cap init "El Rey de la Noche" com.rdln.app`
3. Reemplazar `localStorage` en `src/store/storageAdapter.ts` por `@capacitor/preferences`.
4. Incorporar retratos ilustrados y arte de fondo por plaza (`ui.fondo_principal`).
