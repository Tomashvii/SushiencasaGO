# Sushi en Casa GO

Plataforma de pedidos y domicilios de **Sushi en Casa** (norte de Bogotá): menú para el cliente, tablet de cocina con comandas en tiempo real y panel de administrador. El domicilio se calcula solo, gratis y con tarifa dinámica por hora pico; los precios del menú son fijos.

## Stack

| Capa | Herramienta |
| --- | --- |
| Frontend | React 19 + Vite 8 + TypeScript + Tailwind 4, PWA (vite-plugin-pwa) |
| Backend | Supabase (plan gratuito): Postgres con RLS, Auth, Realtime, Storage y Edge Functions |
| Mapa | Leaflet + teselas de OpenStreetMap |
| Ubicar direcciones | Lector propio de nomenclatura colombiana + Overpass API (esquina) + Photon (texto) |
| Distancia y tiempo | openrouteservice (llave gratuita) con caché de 30 días y respaldo Haversine × 1,35 |
| Factura | jsPDF en tirilla de 80 mm |
| Gráficas | Recharts |

Identidad visual tomada de la carta 2026: carbón `#1A1A1A`, coral `#FF5733`, crema `#F0E2D1`, papel `#EBDDCB`; títulos en Gelasio (equivalente libre de Georgia) y textos en Jost (sans ligera parecida a Geosans Light).

## Rutas

| Ruta | Quién | Qué hace |
| --- | --- | --- |
| `/` | Cliente | Menú por categorías, adiciones y salsas por plato |
| `/carrito` | Cliente | Carrito, datos, pin en el mapa, cupón, domicilio y total |
| `/pedido/:numero` | Cliente | Confirmación; abre WhatsApp con el mensaje escrito |
| `/cocina` | Cocina, admin | Comandas en tiempo real, estados, factura PDF e impresión |
| `/admin` | Admin | Métricas, pedidos, platos, adiciones, cupones y tarifas de domicilio |
| `/login` | Equipo | Ingreso con correo y contraseña |

## Cómo se calcula el domicilio

Todo ocurre en el servidor (`supabase/functions/cotizar` y `crear-pedido`); el navegador nunca envía precios.

1. El cliente escribe la dirección y confirma su puerta con un pin en el mapa.
2. Se verifica que el pin esté dentro del polígono de cobertura.
3. Se pide la ruta cocina → pin a openrouteservice. Si falla o no hay llave, se usa línea recta × `factor_haversine`.
4. `domicilio = min(tope, max(mínimo, redondeo_hacia_arriba(tarifa_del_rango(km) × multiplicador_de_la_franja)))`.
5. La franja vigente se decide en hora de Bogotá; si coinciden varias gana el multiplicador más alto. El recargo manual (lluvia, alta demanda) se prende desde la tablet de cocina (botón de lluvia, 1 a 4 horas) o desde el panel, y se apaga solo. Las horas pico no se tocan a mano: las aplica la franja.
6. El pedido guarda km, fuente de la distancia, tarifa base, franja y multiplicador para auditar cada cobro.

La lógica pura vive en `supabase/functions/_shared/tarifa.ts` y `pedido.ts`, con pruebas en Vitest.

## Puesta en marcha

### 1. Supabase

El proyecto ya existe (`sushiencasaGO`). Para uno nuevo, aplica en orden los archivos de `supabase/migrations/` (con la CLI: `supabase db push`).

Despliega las funciones (desde la raíz del repo, con la [CLI de Supabase](https://supabase.com/docs/guides/cli)):

```bash
supabase functions deploy cotizar --no-verify-jwt
supabase functions deploy crear-pedido --no-verify-jwt
```

Llave gratuita de openrouteservice (opcional pero recomendada; sin ella se usa la línea recta):

```bash
supabase secrets set ORS_API_KEY=tu_llave   # https://openrouteservice.org/dev/#/signup
```

### 2. Usuarios del equipo

1. En Supabase, **Authentication → Users → Add user**, crea el usuario con correo y contraseña.
2. En el **SQL Editor**, asígnale el rol:

```sql
insert into public.perfiles (id, nombre, rol)
select id, 'Cocina', 'cocina' from auth.users where email = 'cocina@ejemplo.com';
-- o 'admin' para el administrador
```

### 3. Frontend

`.env.development` y `.env.production` ya apuntan al proyecto de Supabase del negocio, así que no hay que configurar nada. Para usar otro proyecto, copia `.env.example` a `.env.local`.

```bash
npm install
npm run dev             # http://localhost:5173
npm test                # pruebas de tarifas, cupones, totales y direcciones
npm run build           # genera dist/ para publicar
```

`dist/` es un sitio estático: sirve en Cloudflare Pages, Netlify o el hosting del dominio actual del negocio. Configura la regla de SPA para que todas las rutas devuelvan `index.html` (`public/_redirects` ya la trae para Cloudflare Pages y Netlify).

### Revisar en GitHub Codespaces

1. En GitHub: **Code → Codespaces → Create codespace on main**. El contenedor instala las dependencias solo (`npm ci`).
2. En la terminal del Codespace:

```bash
npm run dev
```

3. Se abre la pestaña **Ports**: abre el puerto **5173** (o el aviso "Open in Browser"). Rutas: `/` menú, `/carrito`, `/cocina`, `/admin`.
4. Para probar la versión compilada (incluye la PWA): `npm run build && npm run preview` y abre el puerto **4173**.
5. Pruebas: `npm test`.

### 4. Tablet de cocina

Abre `/cocina` en la tablet, inicia sesión y usa "Agregar a pantalla de inicio" para dejarla como app de pantalla completa. Toca "Activar sonido" una vez por sesión (los navegadores lo exigen). La pantalla se mantiene encendida mientras la app está abierta.

## Pendientes con el negocio

- Dirección exacta de la cocina (origen) y barrios de cobertura: hoy hay valores aproximados del mapa de la carta.
- Tarifas reales por rango, horas pico y multiplicadores: hoy son de ejemplo.
- Número de WhatsApp que recibe pedidos: hoy es el de la carta (318 585 2545).
- Fotos en alta resolución si se quieren reemplazar las extraídas de la carta.

## Límites del plan gratuito

- Supabase pausa el proyecto tras 7 días sin actividad: con pedidos diarios no pasa; si cierran por vacaciones, entrar al panel lo reactiva.
- openrouteservice tiene cuota diaria gratuita; la caché por coordenada y el respaldo Haversine evitan que un pico de pedidos la agote.
- Overpass y Photon son servicios públicos de OpenStreetMap: se consultan solo al presionar "Buscar" o al salir del campo de dirección.
