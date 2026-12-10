import { useEffect, useMemo, useState } from 'react'
import type { Adicion, Producto } from '../lib/tipos'
import { pesos, urlPublica } from '../lib/formato'
import { useCarrito, type AdicionElegida } from '../lib/carrito'
import Contador from './Contador'
import SelectorSabores, { totalGrupo, type Eleccion } from './SelectorSabores'

export default function HojaProducto({
  producto,
  adiciones,
  productos = [],
  onCerrar,
}: {
  producto: Producto
  adiciones: Adicion[]
  productos?: Producto[]
  onCerrar: () => void
}) {
  const agregar = useCarrito((s) => s.agregar)
  const permitidas = useMemo(() => adiciones.filter((a) => producto.adiciones.includes(a.id)), [adiciones, producto])
  const extras = permitidas.filter((a) => a.tipo === 'extra')
  const salsas = permitidas.filter((a) => a.tipo === 'salsa')

  const [cantidades, setCantidades] = useState<Record<string, number>>({})
  // La salsa incluida (precio 0) viene marcada por defecto
  const [salsasElegidas, setSalsasElegidas] = useState<Set<string>>(() => new Set(salsas.filter((s) => s.precio === 0).map((s) => s.id)))
  const [nota, setNota] = useState('')
  const [cantidad, setCantidad] = useState(1)
  const grupos = useMemo(() => (producto.grupos ?? []).filter((g) => g.id), [producto])
  const [eleccion, setEleccion] = useState<Eleccion>({})
  const [resaltar, setResaltar] = useState<string | null>(null)
  const faltan = grupos.reduce((t, g) => t + Math.max(0, g.cantidad - totalGrupo(eleccion, g.id!)), 0)

  useEffect(() => {
    const cerrarConEsc = (e: KeyboardEvent) => e.key === 'Escape' && onCerrar()
    document.addEventListener('keydown', cerrarConEsc)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', cerrarConEsc)
      document.body.style.overflow = ''
    }
  }, [onCerrar])

  const elegidas: AdicionElegida[] = [
    ...extras.filter((a) => (cantidades[a.id] ?? 0) > 0).map((a) => ({ adicion_id: a.id, nombre: a.nombre, tipo: a.tipo, precio: a.precio, cantidad: cantidades[a.id] })),
    ...salsas.filter((a) => salsasElegidas.has(a.id)).map((a) => ({ adicion_id: a.id, nombre: a.nombre, tipo: a.tipo, precio: a.precio, cantidad: 1 })),
  ]
  const unitario = producto.precio + elegidas.reduce((t, a) => t + a.precio * a.cantidad, 0)

  const alternarSalsa = (id: string) =>
    setSalsasElegidas((s) => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })

  const confirmar = () => {
    const incompleto = grupos.find((g) => totalGrupo(eleccion, g.id!) !== g.cantidad)
    if (incompleto) {
      setResaltar(incompleto.id!)
      document.getElementById(`grupo-${incompleto.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      return
    }
    const nombres = new Map(productos.map((p) => [p.id, p.nombre]))
    const sabores = grupos.flatMap((g) =>
      Object.entries(eleccion[g.id!] ?? {})
        .filter(([, n]) => n > 0)
        .map(([producto_id, n]) => ({ grupo_id: g.id!, producto_id, nombre: nombres.get(producto_id) ?? '', cantidad: n })),
    )
    agregar({
      producto_id: producto.id,
      nombre: producto.nombre,
      foto_url: producto.foto_url,
      precio_base: producto.precio,
      cantidad,
      adiciones: elegidas,
      ...(sabores.length ? { sabores } : {}),
      nota: nota.trim(),
    })
    onCerrar()
  }

  return (
    <div className="fixed inset-0 z-[1000] flex items-end justify-center bg-carbon/60 sm:items-center" onClick={onCerrar}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="titulo-producto"
        className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-crema shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative h-52 shrink-0 bg-papel sm:h-60">
          {producto.foto_url && <img src={urlPublica(producto.foto_url)} alt="" className="h-full w-full object-cover" />}
          <button
            type="button"
            onClick={onCerrar}
            className="absolute left-3 top-3 grid h-10 w-10 place-items-center rounded-full bg-carbon/80 text-xl text-marfil"
            aria-label="Cerrar"
          >
            ×
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 pb-4 pt-4">
          <div className="flex items-start justify-between gap-4">
            <h2 id="titulo-producto" className="font-serif text-2xl font-bold">
              {producto.nombre}
            </h2>
            <span className="pt-1 font-semibold">{pesos(producto.precio)}</span>
          </div>
          <p className="mt-1 font-light text-tinta">{producto.descripcion}</p>

          {grupos.length > 0 && (
            <SelectorSabores
              grupos={grupos}
              productos={productos}
              eleccion={eleccion}
              onCambio={(e) => {
                setEleccion(e)
                setResaltar(null)
              }}
              resaltar={resaltar}
            />
          )}

          {extras.length > 0 && (
            <section className="mt-6">
              <h3 className="titulo-seccion">Adiciones</h3>
              <ul className="mt-3 space-y-3">
                {extras.map((a) => (
                  <li key={a.id} className="flex items-center gap-3">
                    {a.foto_url && <img src={urlPublica(a.foto_url)} alt="" className="h-12 w-12 rounded-lg object-cover" />}
                    <div className="min-w-0 flex-1">
                      <p className="font-medium leading-tight">{a.nombre}</p>
                      {a.descripcion && <p className="text-xs font-light text-tinta">{a.descripcion}</p>}
                    </div>
                    <span className="text-sm">+{pesos(a.precio)}</span>
                    <Contador
                      etiqueta={a.nombre}
                      valor={cantidades[a.id] ?? 0}
                      max={10}
                      onCambio={(v) => setCantidades((c) => ({ ...c, [a.id]: v }))}
                    />
                  </li>
                ))}
              </ul>
            </section>
          )}

          {salsas.length > 0 && (
            <section className="mt-6">
              <h3 className="titulo-seccion">Salsas</h3>
              <ul className="mt-3 space-y-2">
                {salsas.map((s) => (
                  <li key={s.id}>
                    <label className="flex cursor-pointer items-center gap-3 py-1">
                      <input
                        type="checkbox"
                        className="h-5 w-5 accent-coral"
                        checked={salsasElegidas.has(s.id)}
                        onChange={() => alternarSalsa(s.id)}
                      />
                      <span className="flex-1">{s.nombre}</span>
                      <span className="text-sm text-tinta">{s.precio === 0 ? 'Incluida' : `+${pesos(s.precio)}`}</span>
                    </label>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="mt-6">
            <label className="etiqueta" htmlFor="nota-producto">
              Nota para la cocina (opcional)
            </label>
            <textarea
              id="nota-producto"
              className="campo min-h-20"
              placeholder={grupos.length ? 'Ej.: sin aguacate en el Tommy Roll' : 'Ej.: sin cilantro'}
              maxLength={200}
              value={nota}
              onChange={(e) => setNota(e.target.value)}
            />
          </section>
        </div>

        <div className="flex items-center gap-3 border-t border-carbon/10 bg-crema px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <Contador etiqueta="Cantidad" valor={cantidad} min={1} onCambio={setCantidad} />
          <button type="button" className={`boton-coral flex-1 ${faltan ? 'opacity-60' : ''}`} onClick={confirmar}>
            {faltan ? `Elige ${faltan} ${faltan === 1 ? 'sabor más' : 'sabores más'}` : `Agregar · ${pesos(unitario * cantidad)}`}
          </button>
        </div>
      </div>
    </div>
  )
}
