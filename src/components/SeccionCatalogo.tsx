import { forwardRef } from 'react'
import type { Categoria, Producto } from '../lib/tipos'
import { pesos } from '../lib/formato'
import TarjetaProducto from './TarjetaProducto'

/** Cuántos productos se muestran en la vista previa de una sección cerrada. */
export const PRODUCTOS_EN_VISTA_PREVIA = 4

type Props = {
  categoria: Categoria
  productos: Producto[]
  abierta: boolean
  onAlternar: () => void
  onAbrirProducto: (p: Producto) => void
}

/**
 * Sección del menú que se despliega.
 * Cerrada: encabezado con resumen y una tira deslizable con los primeros productos.
 * Abierta: la cuadrícula completa de siempre.
 */
const SeccionCatalogo = forwardRef<HTMLElement, Props>(function SeccionCatalogo(
  { categoria, productos, abierta, onAlternar, onAbrirProducto },
  ref,
) {
  const idContenido = `contenido-${categoria.slug}`
  const desde = Math.min(...productos.map((p) => p.precio))
  const vistaPrevia = productos.slice(0, PRODUCTOS_EN_VISTA_PREVIA)
  const restantes = productos.length - vistaPrevia.length

  return (
    <section id={categoria.slug} ref={ref} className="scroll-mt-20 pt-6">
      <button
        type="button"
        onClick={onAlternar}
        aria-expanded={abierta}
        aria-controls={idContenido}
        className="group flex w-full items-center gap-3 text-left"
      >
        <span className="min-w-0 flex-1">
          <span className="titulo-seccion text-base">{categoria.nombre}</span>
          <span className="mt-1 block text-sm font-light text-tinta">
            {productos.length} {productos.length === 1 ? 'producto' : 'productos'} · desde {pesos(desde)}
          </span>
        </span>
        <span
          className={`flex shrink-0 items-center gap-1 rounded-full border px-3 py-1.5 text-sm transition ${
            abierta ? 'border-carbon bg-carbon text-crema' : 'border-carbon/70 group-hover:bg-carbon group-hover:text-crema'
          }`}
        >
          {abierta ? 'Ocultar' : 'Ver todo'}
          <svg viewBox="0 0 20 20" className={`h-4 w-4 transition-transform ${abierta ? 'rotate-180' : ''}`} aria-hidden>
            <path d="M5 7.5l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      </button>

      {categoria.slug === 'ceviches' && (
        <p className="mt-2 text-sm font-light text-tinta">Todos nuestros ceviches vienen acompañados de platanitos.</p>
      )}

      <div id={idContenido}>
        {abierta ? (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {productos.map((p) => (
              <TarjetaProducto key={p.id} producto={p} onAbrir={() => onAbrirProducto(p)} />
            ))}
          </div>
        ) : (
          <ul className="-mx-4 mt-3 flex snap-x gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none]" aria-label={`Vista previa de ${categoria.nombre}`}>
            {vistaPrevia.map((p) => (
              <li key={p.id} className="w-32 shrink-0 snap-start sm:w-40">
                <button
                  type="button"
                  onClick={() => onAbrirProducto(p)}
                  className="tarjeta group block w-full overflow-hidden text-left transition hover:ring-coral/60"
                >
                  <div className="aspect-square w-full overflow-hidden bg-papel">
                    {p.foto_url && (
                      <img src={p.foto_url} alt="" loading="lazy" className="h-full w-full object-cover transition duration-300 group-hover:scale-105" />
                    )}
                  </div>
                  <div className="p-2">
                    <p className="line-clamp-2 min-h-[2.5em] font-serif text-sm font-bold leading-tight">{p.nombre}</p>
                    <p className="mt-0.5 text-sm">{pesos(p.precio)}</p>
                  </div>
                </button>
              </li>
            ))}
            <li className="w-32 shrink-0 snap-start sm:w-40">
              <button
                type="button"
                onClick={onAlternar}
                className="grid h-full min-h-40 w-full place-items-center rounded-2xl border-2 border-dashed border-carbon/30 p-3 text-center transition hover:border-coral hover:bg-marfil/60"
              >
                <span>
                  <span className="block font-serif text-2xl font-bold">{restantes > 0 ? `+${restantes}` : '▾'}</span>
                  <span className="mt-1 block text-sm font-light">{restantes > 0 ? 'Ver todos' : 'Ver descripciones'}</span>
                </span>
              </button>
            </li>
          </ul>
        )}
      </div>
    </section>
  )
})

export default SeccionCatalogo
