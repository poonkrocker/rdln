# Guía de Dirección de Arte e Insumos Gráficos (`rdln`)

Basado en `prompts_cordoba_nightlife.zip` y los 4 mockups de referencia.

## Paleta Oficial y Estilo
- **Estilo:** Pixel-art 16-bit de fines de los 90s / principios de los 2000s (estilo *Pizza Tycoon* / juegos PC de gestión), contorno negro nítido, sin fotorrealismo, sin 3D y sin marcas reales.
- **Paleta nocturna principal:**
  - Fondo navy profundo: `#0B0F2A`
  - Magenta neón (acentos / CTA / alertas): `#FF2E93`
  - Cian eléctrico (energía / pins NPC): `#19E3FF`
  - Amarillo cálido (plata / tags barrio / botones continuar): `#FFD23F`
- **Interfaz:** Ventanas retro con biseles grises 3D (`#D4DAE6`), barras de título azul rey (`#10329E` → `#2A5DE0`) o magenta para noches exitosas.

## Assets ya integrados en `public/art/`
| Archivo | Dimensión | Uso actual |
|---|---|---|
| `scene_cordoba.webp` | 920×690 | Escena inicial (depto en Córdoba con mate, termo y vista a la catedral) |
| `scene_club.webp` | 920×690 | Escena de progreso (Esc. 4+ o local propio) y fondo del resumen de noche |
| `map_cordoba.webp` | 760×1013 | Mapa isométrico interactivo de Córdoba (Alberdi, Centro, Nueva Córdoba, La Cañada, Suquía) |
| `portrait_happy.webp` | 256×256 | Retrato del protagonista festejando en «Sábado – Noche de Éxito» |
| `favicon.svg` | 32×32 | Ícono pixel-art corona en pestaña del navegador |

## Checklist de Insumos Gráficos Recomendados

> **Tip importante:** pedir siempre **arte puro sin texto, sin botones ni marcos UI** (el texto y las ventanas los dibuja React para que escalen bien y se puedan traducir/cambiar números).

### Prioridad P0 — Impacto inmediato en la pantalla principal
1. **`public/art/portrait_neutral.webp`** (`256×256`, fondo `#0B0F2A`): protagonista tranquilo / pensativo (misma cara, pelo, buzo a rayas y curita en la mejilla) para el HUD superior.
2. **`public/art/portrait_tired.webp`** (`256×256`, fondo `#0B0F2A`): protagonista ojeroso / cansado cuando la energía baja de `3/10`.
3. **`public/art/portrait_worried.webp`** (`256×256`, fondo `#0B0F2A`): protagonista nervioso / transpirando para «Noche complicada», eventos críticos o Cobanímetro `>= 60`.
4. **`public/art/event_backstage.webp`** (`920×690`, 4:3): escena del mockup `03_evento_aleatorio_viernes` — backstage precario con cables enredados, consola golpeada y sonidista enojado (sin globos de diálogo).

### Prioridad P1 — Identidad de las otras plazas y progresión
5. **`public/art/map_tucuman.webp`** (`760×1013`, 3:4): mapa isométrico nocturno de San Miguel de Tucumán (Parque 9 de Julio, Yerba Buena, Ciudadela, Barrio Sur).
6. **`public/art/map_santiago.webp`** (`760×1013`, 3:4): mapa isométrico nocturno de Santiago del Estero / La Banda (patios guaracheros, Costanera, río Dulce, Ruta 34).
7. **`public/art/map_moron.webp`** (`760×1013`, 3:4): mapa isométrico nocturno de Morón / Oeste AMBA (estación Sarmiento, Haedo, Castelar, avenidas con boliches).
8. **`public/art/portrait_pro_happy.webp` y `portrait_pro_neutral.webp`** (`256×256`): evolución del protagonista (Esc. 6+, según `06_personaje_evolucion.txt` — mejor ropa sin perder raíz barrial).
9. **`public/art/scene_stadium.webp`** (`920×690`, 4:3): estadio/arena repleta para Esc. 7–10 (*Arena Circunvalación* / *Monumental Sur*).

### Prioridad P2 — Dueños NPC, Auspiciantes y Eventos especiales
10. **Retratos de dueños NPC de Córdoba** (`256×256`, fondo `#0B0F2A`):
    - `owner_ruiz.webp` (*Don Ruiz* — vieja guardia cuartetera)
    - `owner_sindicato.webp` (*Consorcio Del Sur* — ejecutivo pesado)
    - `owner_valdez.webp` (*Nora Valdez* — operadora prolija)
    - `owner_farias.webp` (*El Pelado Farías* — borde callejero)
11. **Logos cuadrados de auspiciantes ficticios** (`128×128`, transparente o fondo `#0B0F2A`):
    - `sponsor_kiosco.webp` (*El Kiosco de la Esquina*)
    - `sponsor_hielo.webp` (*Hielo y Bebidas Alberdi*)
    - `sponsor_radio.webp` (*FM La Docta 99.5*)
    - `sponsor_distribuidora.webp` (*Distribuidora El Norte*)
12. **Escenas de eventos icónicos** (`920×690`, 4:3):
    - `event_combi_ruta.webp` (combi pinchada en Río Segundo de noche)
    - `event_arrest.webp` (control / patrullero afuera del baile)
    - `event_ambush.webp` (auto sospechoso esperando a la salida — advertencia de emboscada)
