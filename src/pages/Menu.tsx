import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import Encabezado from '../components/Encabezado'
import SeccionCatalogo from '../components/SeccionCatalogo'
import HojaProducto from '../components/HojaProducto'
import Cargando from '../components/Cargando'
import { cargarCatalogo, type Catalogo } from '../lib/api'
import { precioUnitario, useCarrito } from '../lib/carrito'
import { pesos } from '../lib/formato'
import type { Producto } from '../lib/tipos'

const CLAVE_ABIERTAS = 'menu-secciones-abiertas'

export default function Menu() {
  const [catalogo, setCatalogo] = useState<Catalogo | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [abierto, setAbierto] = useState<Producto | null>(null)
  const [activa, setActiva] = useState<string | null>(null)
  const secciones = useRef<Record<string, HTMLElement | null>>({})
  // Secciones desplegadas; se recuerdan en la sesión para que al volver del carrito sigan igual.
  const [abiertas, setAbiertas] = useState<Set<string>>(() => {
    try {
      return new Set(JSON.parse(sessionStorage.getItem(CLAVE_ABIERTAS) ?? '[]') as string[])
    } catch {
      return new Set()
    }
  })
  useEffect(() => {
    sessionStorage.setItem(CLAVE_ABIERTAS, JSON.stringify([...abiertas]))
  }, [abiertas])
  const alternar = (slug: string) =>
    setAbiertas((a) => {
      const n = new Set(a)
      if (n.has(slug)) n.delete(slug)
      else n.add(slug)
      return n
    })
  const lineas = useCarrito((s) => s.lineas)
  const unidades = lineas.reduce((t, l) => t + l.cantidad, 0)
  const total = lineas.reduce((t, l) => t + precioUnitario(l) * l.cantidad, 0)

  const cargar = () => {
    setError(null)
    cargarCatalogo()
      .then(setCatalogo)
      .catch(() => setError('No pudimos cargar el menú. Revisa tu conexión e intenta de nuevo.'))
  }
  useEffect(cargar, [])

  const porCategoria = useMemo(() => {
    if (!catalogo) return []
    return catalogo.categorias
      .map((c) => ({ categoria: c, productos: catalogo.productos.filter((p) => p.categoria_id === c.id) }))
      .filter((g) => g.productos.length > 0)
  }, [catalogo])

  // Resalta la categoría visible al hacer scroll
  useEffect(() => {
    if (!porCategoria.length) return
    const obs = new IntersectionObserver(
      (entradas) => {
        const visible = entradas.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0]
        if (visible) setActiva(visible.target.id)
      },
      { rootMargin: '-120px 0px -60% 0px' },
    )
    Object.values(secciones.current).forEach((el) => el && obs.observe(el))
    return () => obs.disconnect()
  }, [porCategoria])

  // Tocar una categoría arriba la despliega y lleva hasta ella.
  const irA = (slug: string) => {
    setAbiertas((a) => (a.has(slug) ? a : new Set(a).add(slug)))
    requestAnimationFrame(() => secciones.current[slug]?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }
  const todasAbiertas = porCategoria.length > 0 && porCategoria.every((g) => abiertas.has(g.categoria.slug))

  return (
    <div className="min-h-dvh pb-28">
      <Encabezado
        derecha={
          <p className="hidden text-right text-sm font-light leading-snug text-crema/90 sm:block">
            Pide en línea
            <br />
            domicilios en el norte de Bogotá
          </p>
        }
      />

      <nav className="sticky top-0 z-[500] border-b border-carbon/10 bg-crema/95 backdrop-blur" aria-label="Categorías">
        <div className="mx-auto flex max-w-5xl gap-2 overflow-x-auto px-4 py-3 [scrollbar-width:none]">
          {porCategoria.map(({ categoria }) => (
            <button
              key={categoria.id}
              type="button"
              onClick={() => irA(categoria.slug)}
              className={`shrink-0 rounded-full border px-4 py-1.5 text-sm transition ${
                activa === categoria.slug ? 'border-coral bg-coral text-carbon' : 'border-carbon/70 hover:bg-carbon hover:text-crema'
              }`}
            >
              {categoria.nombre}
            </button>
          ))}
        </div>
      </nav>

      <main className="mx-auto max-w-5xl px-4">
        {error && (
          <div className="mt-10 rounded-xl bg-marfil p-4 text-center">
            <p>{error}</p>
            <button type="button" className="boton-borde mt-3" onClick={cargar}>
              Reintentar
            </button>
          </div>
        )}
        {!catalogo && !error && <Cargando texto="Cargando el menú…" />}
        {porCategoria.length > 0 && (
          <div className="flex justify-end pt-4">
            <button
              type="button"
              className="text-sm underline underline-offset-4"
              onClick={() => setAbiertas(todasAbiertas ? new Set() : new Set(porCategoria.map((g) => g.categoria.slug)))}
            >
              {todasAbiertas ? 'Ocultar todas las secciones' : 'Ver todo el menú'}
            </button>
          </div>
        )}
        {porCategoria.map(({ categoria, productos }) => (
          <SeccionCatalogo
            key={categoria.id}
            ref={(el) => {
              secciones.current[categoria.slug] = el
            }}
            categoria={categoria}
            productos={productos}
            abierta={abiertas.has(categoria.slug)}
            onAlternar={() => alternar(categoria.slug)}
            onAbrirProducto={setAbierto}
          />
        ))}

        {catalogo && (
          <footer className="mt-16 border-t border-carbon/10 py-8 text-center text-sm font-light text-tinta">
            <p className="font-serif text-base text-carbon">Aprende · Prepara · Disfruta</p>
            <p className="mt-1">Domicilios en el norte de Bogotá · Precios en pesos colombianos</p>
          </footer>
        )}
      </main>

      {unidades > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-[600] p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <Link
            to="/carrito"
            className="mx-auto flex max-w-lg items-center justify-between rounded-full bg-carbon px-5 py-3 text-crema shadow-xl"
          >
            <span className="text-sm">
              {unidades} {unidades === 1 ? 'producto' : 'productos'} · <strong className="font-semibold">{pesos(total)}</strong>
            </span>
            <span className="rounded-full bg-coral px-4 py-1.5 text-sm font-medium text-carbon">Ver carrito</span>
          </Link>
        </div>
      )}

      {abierto && catalogo && <HojaProducto producto={abierto} adiciones={catalogo.adiciones} onCerrar={() => setAbierto(null)} />}
    </div>
  )
}
