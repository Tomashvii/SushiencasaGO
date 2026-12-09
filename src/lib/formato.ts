export { formatoPesos as pesos } from '../../supabase/functions/_shared/pedido.ts'

export function horaCorta(iso: string): string {
  return new Date(iso).toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit', timeZone: 'America/Bogota' })
}

export function fechaCorta(iso: string): string {
  return new Date(iso).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', timeZone: 'America/Bogota' })
}

export function haceMinutos(iso: string, ahora = Date.now()): string {
  const min = Math.max(0, Math.round((ahora - new Date(iso).getTime()) / 60000))
  if (min < 1) return 'Ahora'
  if (min < 60) return `Hace ${min} min`
  const h = Math.floor(min / 60)
  return `Hace ${h} h ${min % 60} min`
}

/** Rutas de /public ("/menu/x.webp") con la base de la app, para que funcionen también en GitHub Pages (/SushiencasaGO/). */
export function urlPublica(url: string): string
export function urlPublica(url: string | null | undefined): string | undefined
export function urlPublica(url: string | null | undefined): string | undefined {
  if (!url) return undefined
  if (!url.startsWith('/') || url.startsWith('//')) return url
  return import.meta.env.BASE_URL.replace(/\/$/, '') + url
}
