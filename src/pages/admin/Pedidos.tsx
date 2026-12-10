import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { pesos, horaCorta, fechaCorta } from '../../lib/formato'
import { descargarFactura } from '../../lib/factura'
import { ESTADOS, type EstadoPedido, type Pedido } from '../../lib/tipos'
import Cargando from '../../components/Cargando'

export default function Pedidos() {
  const [lista, setLista] = useState<Pedido[] | null>(null)
  const [filtro, setFiltro] = useState<EstadoPedido | 'todos'>('todos')
  const [abierto, setAbierto] = useState<string | null>(null)
  const [pagina, setPagina] = useState(0)
  const POR_PAGINA = 30

  const cargar = useCallback(async () => {
    let q = supabase
      .from('pedidos')
      .select('*, pedido_items(*, pedido_item_adiciones(*))')
      .order('creado_en', { ascending: false })
      .range(pagina * POR_PAGINA, pagina * POR_PAGINA + POR_PAGINA - 1)
    if (filtro !== 'todos') q = q.eq('estado', filtro)
    const { data } = await q
    setLista((data ?? []) as Pedido[])
  }, [filtro, pagina])

  useEffect(() => {
    cargar()
  }, [cargar])

  const cambiar = async (p: Pedido, estado: EstadoPedido) => {
    await supabase.from('pedidos').update({ estado }).eq('id', p.id)
    cargar()
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-serif text-3xl font-bold">Pedidos</h1>
        <select className="campo w-auto py-2" value={filtro} onChange={(e) => (setPagina(0), setFiltro(e.target.value as EstadoPedido | 'todos'))}>
          <option value="todos">Todos los estados</option>
          {ESTADOS.map((e) => (
            <option key={e.valor} value={e.valor}>
              {e.nombre}
            </option>
          ))}
        </select>
      </div>
      {!lista ? (
        <Cargando />
      ) : (
        <div className="divide-y divide-carbon/10 overflow-hidden rounded-2xl bg-marfil ring-1 ring-carbon/10">
          {lista.map((p) => (
            <div key={p.id}>
              <button className="grid w-full grid-cols-[80px_1fr_auto] items-center gap-3 p-3 text-left text-sm sm:grid-cols-[80px_120px_1fr_120px_140px]" onClick={() => setAbierto(abierto === p.id ? null : p.id)}>
                <span className="font-semibold">#{p.numero}</span>
                <span className="hidden sm:block">
                  {fechaCorta(p.creado_en)} {horaCorta(p.creado_en)}
                </span>
                <span className="truncate">{p.cliente_nombre}</span>
                <span className="hidden text-right sm:block">{pesos(p.total)}</span>
                <span className="text-right">{ESTADOS.find((e) => e.valor === p.estado)?.nombre}</span>
              </button>
              {abierto === p.id && (
                <div className="grid gap-4 bg-crema/60 p-4 text-sm sm:grid-cols-2">
                  <div>
                    <p>
                      <strong>{p.cliente_nombre}</strong> · {p.cliente_telefono}
                    </p>
                    <p>
                      {p.direccion}
                      {p.direccion_detalle && ` (${p.direccion_detalle})`}
                    </p>
                    {p.observaciones && <p className="mt-1">📝 {p.observaciones}</p>}
                    <ul className="mt-3 space-y-1">
                      {p.pedido_items?.map((i) => (
                        <li key={i.id}>
                          {i.cantidad} × {i.nombre} — {pesos(i.subtotal)}
                          {!!i.sabores?.length && (
                            <span className="block pl-4 text-sm">🍣 {i.sabores.map((s) => (s.cantidad > 1 ? `${s.cantidad}× ${s.nombre}` : s.nombre)).join(', ')}</span>
                          )}
                          {i.pedido_item_adiciones.length > 0 && (
                            <span className="text-tinta"> ({i.pedido_item_adiciones.map((a) => a.nombre).join(', ')})</span>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="space-y-1">
                    <p>Subtotal: {pesos(p.subtotal)}</p>
                    {p.descuento > 0 && (
                      <p>
                        Descuento {p.cupon_codigo}: −{pesos(p.descuento)}
                      </p>
                    )}
                    <p>
                      Domicilio: {pesos(p.domicilio_total)} · {Number(p.domicilio_km).toFixed(1)} km ({p.fuente_distancia}) · tarifa base {pesos(p.tarifa_base)} × {p.multiplicador} ({p.franja})
                    </p>
                    <p className="font-semibold">Total: {pesos(p.total)}</p>
                    <div className="flex flex-wrap items-center gap-2 pt-2">
                      <select className="campo w-auto py-1.5" value={p.estado} onChange={(e) => cambiar(p, e.target.value as EstadoPedido)}>
                        {ESTADOS.map((e) => (
                          <option key={e.valor} value={e.valor}>
                            {e.nombre}
                          </option>
                        ))}
                      </select>
                      <button className="underline" onClick={() => descargarFactura(p)}>
                        Descargar factura
                      </button>
                      <a className="underline" target="_blank" rel="noreferrer" href={`https://www.openstreetmap.org/?mlat=${p.lat}&mlon=${p.lng}#map=17/${p.lat}/${p.lng}`}>
                        Ver en el mapa
                      </a>
                    </div>
                  </div>
                </div>
              )}
            </div>
          ))}
          {!lista.length && <p className="p-6 text-center text-tinta">No hay pedidos.</p>}
        </div>
      )}
      <div className="flex justify-between">
        <button className="boton-borde py-2" disabled={pagina === 0} onClick={() => setPagina((p) => p - 1)}>
          Anteriores
        </button>
        <button className="boton-borde py-2" disabled={(lista?.length ?? 0) < POR_PAGINA} onClick={() => setPagina((p) => p + 1)}>
          Más antiguos
        </button>
      </div>
    </div>
  )
}
