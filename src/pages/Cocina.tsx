import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import Encabezado from '../components/Encabezado'
import InterruptorLluvia from '../components/InterruptorLluvia'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/auth'
import { descargarFactura, imprimirFactura } from '../lib/factura'
import { haceMinutos, pesos } from '../lib/formato'
import type { EstadoPedido, Pedido } from '../lib/tipos'

const COLUMNAS: { estado: EstadoPedido; titulo: string; accion: string; siguiente: EstadoPedido; color: string }[] = [
  { estado: 'nuevo', titulo: 'Nuevos', accion: 'Aceptar', siguiente: 'en_preparacion', color: 'bg-coral' },
  { estado: 'en_preparacion', titulo: 'En preparación', accion: 'Marcar listo', siguiente: 'listo', color: 'bg-carbon' },
  { estado: 'listo', titulo: 'Listos', accion: 'Entregado', siguiente: 'entregado', color: 'bg-tinta/60' },
]

const SELECCION = '*, pedido_items(*, pedido_item_adiciones(*))'

function sonar() {
  try {
    const ctx = new AudioContext()
    ;[0, 0.25].forEach((t) => {
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.frequency.value = 880
      g.gain.setValueAtTime(0.25, ctx.currentTime + t)
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + t + 0.2)
      o.connect(g).connect(ctx.destination)
      o.start(ctx.currentTime + t)
      o.stop(ctx.currentTime + t + 0.2)
    })
  } catch {
    /* sin audio */
  }
}

export default function Cocina() {
  const { salir, rol } = useAuth()
  const [pedidos, setPedidos] = useState<Pedido[]>([])
  const [conectado, setConectado] = useState(false)
  const [sonidoActivo, setSonidoActivo] = useState(false)
  const [, setReloj] = useState(0)
  const sonidoRef = useRef(false)
  sonidoRef.current = sonidoActivo

  const cargar = useCallback(async () => {
    const desde = new Date(Date.now() - 24 * 3600 * 1000).toISOString()
    const { data } = await supabase
      .from('pedidos')
      .select(SELECCION)
      .in('estado', ['nuevo', 'en_preparacion', 'listo'])
      .gte('creado_en', desde)
      .order('creado_en')
    if (data) setPedidos(data as Pedido[])
  }, [])

  useEffect(() => {
    cargar()
    const canal = supabase
      .channel('comandas')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'pedidos' }, async (msg) => {
        // Los ítems se insertan justo después del pedido: se espera un momento antes de leerlo completo.
        await new Promise((r) => setTimeout(r, 1200))
        const { data } = await supabase.from('pedidos').select(SELECCION).eq('id', (msg.new as Pedido).id).single()
        if (data) {
          setPedidos((p) => [...p.filter((x) => x.id !== data.id), data as Pedido])
          if (sonidoRef.current) sonar()
        }
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'pedidos' }, (msg) => {
        const nuevo = msg.new as Pedido
        setPedidos((p) => p.map((x) => (x.id === nuevo.id ? { ...x, estado: nuevo.estado } : x)))
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'pedidos' }, (msg) => {
        setPedidos((p) => p.filter((x) => x.id !== (msg.old as Pedido).id))
      })
      .subscribe((estado) => {
        setConectado(estado === 'SUBSCRIBED')
        if (estado === 'SUBSCRIBED') cargar() // al reconectar, recupera lo que llegó mientras tanto
      })
    const reloj = setInterval(() => setReloj((n) => n + 1), 30000)
    return () => {
      supabase.removeChannel(canal)
      clearInterval(reloj)
    }
  }, [cargar])

  // Mantiene la pantalla de la tablet encendida
  useEffect(() => {
    let candado: WakeLockSentinel | null = null
    const pedir = async () => {
      try {
        candado = await navigator.wakeLock?.request('screen')
      } catch {
        /* no soportado */
      }
    }
    pedir()
    const alVolver = () => document.visibilityState === 'visible' && pedir()
    document.addEventListener('visibilitychange', alVolver)
    return () => {
      document.removeEventListener('visibilitychange', alVolver)
      candado?.release()
    }
  }, [])

  const cambiarEstado = async (pedido: Pedido, estado: EstadoPedido) => {
    setPedidos((p) => p.map((x) => (x.id === pedido.id ? { ...x, estado } : x)))
    const { error } = await supabase.from('pedidos').update({ estado }).eq('id', pedido.id)
    if (error) {
      alert('No se pudo actualizar el pedido. Revisa la conexión.')
      cargar()
    }
  }

  const conteo = (e: EstadoPedido) => pedidos.filter((p) => p.estado === e).length

  return (
    <div className="flex min-h-dvh flex-col bg-carbon/5">
      <Encabezado
        compacto
        derecha={
          <>
            <span className="hidden font-serif text-lg tracking-[0.25em] uppercase sm:inline">Cocina · Comandas</span>
            <span className={`h-2.5 w-2.5 rounded-full ${conectado ? 'bg-green-400' : 'bg-coral animate-pulse'}`} title={conectado ? 'En vivo' : 'Reconectando'} />
            <span className="text-sm">
              Nuevos {conteo('nuevo')} · En preparación {conteo('en_preparacion')} · Listos {conteo('listo')}
            </span>
            {rol === 'admin' && (
              <Link to="/admin" className="text-sm underline">
                Panel
              </Link>
            )}
            <button className="text-sm underline" onClick={salir}>
              Salir
            </button>
          </>
        }
      />

      {!sonidoActivo && (
        <button className="mx-auto mt-3 rounded-full bg-coral px-5 py-2 text-sm font-medium" onClick={() => (setSonidoActivo(true), sonar())}>
          Activar sonido de pedidos nuevos
        </button>
      )}

      <InterruptorLluvia />

      <main className="grid flex-1 gap-4 p-4 md:grid-cols-3">
        {COLUMNAS.map((col) => (
          <section key={col.estado} className="flex min-h-0 flex-col">
            <h2 className="titulo-seccion mb-3">{col.titulo}</h2>
            <div className="space-y-4 overflow-y-auto">
              {pedidos
                .filter((p) => p.estado === col.estado)
                .map((p) => (
                  <article key={p.id} className="tarjeta overflow-hidden">
                    <div className={`h-1.5 ${col.color}`} />
                    <div className="p-4">
                      <div className="flex items-baseline justify-between">
                        <h3 className="font-serif text-2xl font-bold">Pedido #{p.numero}</h3>
                        <span className="text-xs text-tinta">{haceMinutos(p.creado_en)}</span>
                      </div>
                      <p className="mt-1 text-sm">
                        {p.cliente_nombre} · {p.cliente_telefono}
                      </p>
                      <p className="text-sm text-tinta">
                        {p.direccion}
                        {p.direccion_detalle ? ` (${p.direccion_detalle})` : ''} · {p.tiempo_estimado_min} min
                      </p>
                      <ul className="mt-3 space-y-2">
                        {p.pedido_items?.map((i) => (
                          <li key={i.id}>
                            <p className="font-medium">
                              {i.cantidad} × {i.nombre}
                            </p>
                            {!!i.sabores?.length && (
                              <p className="text-sm font-medium text-carbon">
                                🍣 {i.sabores.map((s) => (s.cantidad > 1 ? `${s.cantidad}× ${s.nombre}` : s.nombre)).join(', ')}
                              </p>
                            )}
                            {i.pedido_item_adiciones.map((a) => (
                              <p key={a.id} className={`text-sm ${a.tipo === 'salsa' ? 'text-tinta' : ''}`}>
                                + {a.cantidad > 1 ? `${a.cantidad}× ` : ''}
                                {a.nombre}
                              </p>
                            ))}
                            {i.nota && <p className="text-sm italic text-coral-oscuro">Nota: {i.nota}</p>}
                          </li>
                        ))}
                      </ul>
                      {p.observaciones && <p className="mt-3 rounded-lg bg-coral/15 p-2 text-sm">📝 {p.observaciones}</p>}
                      <p className="mt-3 text-lg font-bold">Total {pesos(p.total)}</p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button className="boton-coral flex-1 py-2.5" onClick={() => cambiarEstado(p, col.siguiente)}>
                          {col.accion}
                        </button>
                        <button className="boton-borde flex-1 py-2.5" onClick={() => imprimirFactura(p)}>
                          Imprimir factura
                        </button>
                        <button className="text-sm underline" onClick={() => descargarFactura(p)}>
                          PDF
                        </button>
                        {col.estado === 'nuevo' && (
                          <button
                            className="text-sm text-coral-oscuro underline"
                            onClick={() => confirm(`¿Cancelar el pedido #${p.numero}?`) && cambiarEstado(p, 'cancelado')}
                          >
                            Cancelar
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                ))}
              {conteo(col.estado) === 0 && <p className="py-6 text-center text-sm text-tinta">Sin pedidos</p>}
            </div>
          </section>
        ))}
      </main>
    </div>
  )
}
