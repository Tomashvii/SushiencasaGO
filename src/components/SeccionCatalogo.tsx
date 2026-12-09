import { forwardRef } from 'react'
import type { Categoria, Producto } from '../lib/tipos'
import { pesos, urlPublica } from '../lib/formato'

type Props = {
  categoria: Categoria
  productos: Producto[]
  onAbrirProducto: (p: Producto) => void
}

/** Sección del menú: todos sus productos en un carrusel que se desliza de lado. */
const SeccionCatalogo = forwardRef<HTMLElement, Props>(function SeccionCatalogo({ categoria, productos, onAbrirProducto }, ref) {
  const desde = Math.min(...productos.map((p) => p.precio))
  return (
    <section id={categoria.slug} ref={ref} className="scroll-mt-20 pt-6">
      <h2 className="titulo-seccion text-base">{categoria.nombre}</h2>
      <p className="mt-1 text-sm font-light text-tinta">
        {productos.length} {productos.length === 1 ? 'producto' : 'productos'} · desde {pesos(desde)}
        {productos.length > 2 && <span className="sm:hidden"> · desliza →</span>}
      </p>
      {categoria.slug === 'ceviches' && (
        <p className="mt-1 text-sm font-light text-tinta">Todos nuestros ceviches vienen acompañados de platanitos.</p>
      )}
      <ul
        className="-mx-4 mt-3 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-3 [scrollbar-width:thin]"
        aria-label={`Productos de ${categoria.nombre}`}
      >
        {productos.map((p) => (
          <li key={p.id} className="w-40 shrink-0 snap-start sm:w-56">
            <button
              type="button"
              onClick={() => onAbrirProducto(p)}
              className="tarjeta group flex h-full w-full flex-col overflow-hidden text-left transition hover:ring-coral/60"
            >
              <div className="aspect-square w-full overflow-hidden bg-papel">
                {p.foto_url && (
                  <img src={urlPublica(p.foto_url)} alt={p.nombre} loading="lazy" className="h-full w-full object-cover transition duration-300 group-hover:scale-105" />
                )}
              </div>
              <div className="flex flex-1 flex-col p-3">
                <h3 className="line-clamp-2 font-serif text-base font-bold leading-tight">{p.nombre}</h3>
                <p className="mt-1 line-clamp-2 text-xs font-light text-tinta">{p.descripcion}</p>
                <div className="mt-auto flex items-center justify-between gap-2 pt-2">
                  <span className="text-sm font-semibold">{pesos(p.precio)}</span>
                  <span className="rounded-full bg-coral px-3 py-1 text-xs font-medium text-carbon">Agregar</span>
                </div>
              </div>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
})

export default SeccionCatalogo
