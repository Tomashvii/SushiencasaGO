import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { ItemParaServidor } from './api'

export type AdicionElegida = { adicion_id: string; nombre: string; tipo: 'extra' | 'salsa'; precio: number; cantidad: number }
export type SaborElegido = { grupo_id: string; producto_id: string; nombre: string; cantidad: number }

export type LineaCarrito = {
  clave: string
  producto_id: string
  nombre: string
  foto_url: string | null
  precio_base: number
  cantidad: number
  adiciones: AdicionElegida[]
  sabores?: SaborElegido[]
  nota: string
}

export function precioUnitario(l: Pick<LineaCarrito, 'precio_base' | 'adiciones'>): number {
  return l.precio_base + l.adiciones.reduce((t, a) => t + a.precio * a.cantidad, 0)
}

function claveLinea(l: Omit<LineaCarrito, 'clave' | 'cantidad'>): string {
  const extras = [...l.adiciones].sort((a, b) => a.adicion_id.localeCompare(b.adicion_id)).map((a) => `${a.adicion_id}x${a.cantidad}`)
  const sabores = [...(l.sabores ?? [])].sort((a, b) => (a.grupo_id + a.producto_id).localeCompare(b.grupo_id + b.producto_id)).map((s) => `${s.grupo_id}:${s.producto_id}x${s.cantidad}`)
  return [l.producto_id, ...extras, ...sabores, l.nota.trim().toLowerCase()].join('|')
}

export type DatosCliente = { nombre: string; telefono: string; direccion: string; direccion_detalle: string; observaciones: string }

type EstadoCarrito = {
  lineas: LineaCarrito[]
  cliente: DatosCliente
  ubicacion: { lat: number; lng: number } | null
  cupon: string
  agregar: (l: Omit<LineaCarrito, 'clave'>) => void
  cambiarCantidad: (clave: string, cantidad: number) => void
  quitar: (clave: string) => void
  vaciar: () => void
  setCliente: (c: Partial<DatosCliente>) => void
  setUbicacion: (u: { lat: number; lng: number } | null) => void
  setCupon: (c: string) => void
}

export const useCarrito = create<EstadoCarrito>()(
  persist(
    (set) => ({
      lineas: [],
      cliente: { nombre: '', telefono: '', direccion: '', direccion_detalle: '', observaciones: '' },
      ubicacion: null,
      cupon: '',
      agregar: (nueva) =>
        set((s) => {
          const clave = claveLinea(nueva)
          const existe = s.lineas.find((l) => l.clave === clave)
          if (existe) {
            return { lineas: s.lineas.map((l) => (l.clave === clave ? { ...l, cantidad: Math.min(50, l.cantidad + nueva.cantidad) } : l)) }
          }
          return { lineas: [...s.lineas, { ...nueva, clave }] }
        }),
      cambiarCantidad: (clave, cantidad) =>
        set((s) => ({
          lineas: cantidad <= 0 ? s.lineas.filter((l) => l.clave !== clave) : s.lineas.map((l) => (l.clave === clave ? { ...l, cantidad: Math.min(50, cantidad) } : l)),
        })),
      quitar: (clave) => set((s) => ({ lineas: s.lineas.filter((l) => l.clave !== clave) })),
      vaciar: () => set({ lineas: [], cupon: '' }),
      setCliente: (c) => set((s) => ({ cliente: { ...s.cliente, ...c } })),
      setUbicacion: (ubicacion) => set({ ubicacion }),
      setCupon: (cupon) => set({ cupon }),
    }),
    { name: 'sushiencasa-carrito', version: 1 },
  ),
)

export function itemsParaServidor(lineas: LineaCarrito[]): ItemParaServidor[] {
  return lineas.map((l) => ({
    producto_id: l.producto_id,
    cantidad: l.cantidad,
    adiciones: l.adiciones.map((a) => ({ adicion_id: a.adicion_id, cantidad: a.cantidad })),
    ...(l.sabores?.length ? { sabores: l.sabores.map((s) => ({ grupo_id: s.grupo_id, producto_id: s.producto_id, cantidad: s.cantidad })) } : {}),
    nota: l.nota || undefined,
  }))
}
