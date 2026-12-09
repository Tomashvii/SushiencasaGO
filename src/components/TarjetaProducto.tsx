import type { Producto } from '../lib/tipos'
import { pesos, urlPublica } from '../lib/formato'

export default function TarjetaProducto({ producto, onAbrir }: { producto: Producto; onAbrir: () => void }) {
  return (
    <button
      type="button"
      onClick={onAbrir}
      className="tarjeta group flex w-full gap-3 overflow-hidden p-2 text-left transition hover:ring-coral/60 sm:flex-col sm:p-0"
    >
      <div className="aspect-square w-28 shrink-0 overflow-hidden rounded-xl bg-papel sm:aspect-[4/3] sm:w-full sm:rounded-none">
        {producto.foto_url && (
          <img
            src={urlPublica(producto.foto_url)}
            alt={producto.nombre}
            loading="lazy"
            className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
          />
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col py-1 pr-1 sm:p-4 sm:pt-2">
        <h3 className="font-serif text-lg font-bold leading-tight">{producto.nombre}</h3>
        <p className="mt-1 line-clamp-2 text-sm font-light text-tinta">{producto.descripcion}</p>
        <div className="mt-auto flex items-center justify-between pt-2">
          <span className="font-semibold">{pesos(producto.precio)}</span>
          <span className="rounded-full bg-coral px-3 py-1 text-sm font-medium text-carbon">Agregar</span>
        </div>
      </div>
    </button>
  )
}
