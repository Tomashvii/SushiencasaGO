import type { GrupoSabores, Producto } from '../lib/tipos'
import { urlPublica } from '../lib/formato'
import Contador from './Contador'

/** Elección por grupo: { [grupo_id]: { [producto_id]: cantidad } } */
export type Eleccion = Record<string, Record<string, number>>

export const totalGrupo = (e: Eleccion, grupoId: string) => Object.values(e[grupoId] ?? {}).reduce((t, n) => t + n, 0)

/** Grupos de sabores estilo Rappi: "Elige 2 rollos classic · 1/2". Con 1 sabor se elige tocando; con más, con + y −. */
export default function SelectorSabores({
  grupos,
  productos,
  eleccion,
  onCambio,
  resaltar,
}: {
  grupos: GrupoSabores[]
  productos: Producto[]
  eleccion: Eleccion
  onCambio: (e: Eleccion) => void
  resaltar: string | null
}) {
  const poner = (g: string, p: string, n: number) => onCambio({ ...eleccion, [g]: { ...(eleccion[g] ?? {}), [p]: n } })
  return (
    <>
      {grupos.map((g) => {
        const id = g.id!
        const opciones = productos.filter((p) => p.categoria_id === g.categoria_id)
        const llevados = totalGrupo(eleccion, id)
        const completo = llevados === g.cantidad
        return (
          <section
            key={id}
            id={`grupo-${id}`}
            className={`mt-6 scroll-mt-4 rounded-2xl transition ${resaltar === id ? 'bg-coral/10 ring-2 ring-coral' : ''}`}
            aria-labelledby={`titulo-grupo-${id}`}
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 id={`titulo-grupo-${id}`} className="font-serif text-lg font-bold leading-tight">
                  {g.nombre}
                </h3>
                <p className="text-sm font-light text-tinta">
                  {g.cantidad === 1 ? 'Elige 1 opción' : `Elige ${g.cantidad}; puedes repetir`}
                </p>
              </div>
              <span
                className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium ${completo ? 'bg-green-800 text-marfil' : 'bg-carbon text-crema'}`}
                aria-live="polite"
              >
                {completo ? 'Listo ✓' : `Obligatorio · ${llevados}/${g.cantidad}`}
              </span>
            </div>
            <ul className="mt-3 divide-y divide-carbon/10 rounded-2xl bg-marfil/80 ring-1 ring-carbon/10">
              {opciones.map((p) => {
                const n = eleccion[id]?.[p.id] ?? 0
                const contenido = (
                  <>
                    {p.foto_url && <img src={urlPublica(p.foto_url)} alt="" className="h-12 w-12 shrink-0 rounded-lg object-cover" />}
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium leading-tight">{p.nombre}</span>
                      <span className="line-clamp-1 block text-xs font-light text-tinta">{p.descripcion.replace(/^\(\d+u\)\s*/, '')}</span>
                    </span>
                  </>
                )
                if (g.cantidad === 1) {
                  return (
                    <li key={p.id}>
                      <label className="flex cursor-pointer items-center gap-3 px-3 py-2">
                        {contenido}
                        <input
                          type="radio"
                          name={`grupo-${id}`}
                          className="h-5 w-5 shrink-0 accent-coral"
                          checked={n === 1}
                          onChange={() => onCambio({ ...eleccion, [id]: { [p.id]: 1 } })}
                        />
                      </label>
                    </li>
                  )
                }
                return (
                  <li key={p.id} className="flex items-center gap-3 px-3 py-2">
                    {contenido}
                    <Contador etiqueta={p.nombre} valor={n} max={n + (g.cantidad - llevados)} onCambio={(v) => poner(id, p.id, v)} />
                  </li>
                )
              })}
              {!opciones.length && <li className="px-3 py-3 text-sm text-tinta">No hay opciones disponibles ahora.</li>}
            </ul>
          </section>
        )
      })}
    </>
  )
}
