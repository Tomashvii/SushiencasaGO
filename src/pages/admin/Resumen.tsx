import { useEffect, useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { supabase } from '../../lib/supabase'
import { pesos, horaCorta } from '../../lib/formato'
import { ESTADOS, type Pedido } from '../../lib/tipos'
import Cargando from '../../components/Cargando'

type Diario = {
  dia: string
  pedidos: number
  ventas: number
  ticket_promedio: number
  domicilios: number
  recargo_hora_pico: number | null
  pedidos_con_cupon: number
  descuentos: number
}
type ProductoDia = { producto_id: string; nombre: string; dia: string; unidades: number; ventas: number }
type CuponDia = { cupon_codigo: string; dia: string; usos: number; descuento_total: number }

const hoyBogota = () => new Date(Date.now() - 5 * 3600 * 1000).toISOString().slice(0, 10)
const restarDias = (iso: string, n: number) => new Date(Date.parse(iso) - n * 864e5).toISOString().slice(0, 10)
const DIAS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']

function Kpi({ titulo, valor, nota }: { titulo: string; valor: string; nota?: string }) {
  return (
    <div className="tarjeta p-4">
      <p className="text-xs font-medium uppercase tracking-[0.15em] text-tinta">{titulo}</p>
      <p className="mt-1 text-2xl font-bold">{valor}</p>
      {nota && <p className="text-xs text-tinta">{nota}</p>}
    </div>
  )
}

export default function Resumen() {
  const [periodo, setPeriodo] = useState<7 | 30 | 90>(7)
  const [diario, setDiario] = useState<Diario[] | null>(null)
  const [productos, setProductos] = useState<ProductoDia[]>([])
  const [cupones, setCupones] = useState<CuponDia[]>([])
  const [recientes, setRecientes] = useState<Pedido[]>([])
  const hoy = hoyBogota()

  useEffect(() => {
    const desde = restarDias(hoy, 365)
    Promise.all([
      supabase.from('metricas_ventas_diarias').select('*').gte('dia', desde).order('dia'),
      supabase.from('metricas_productos').select('*').gte('dia', restarDias(hoy, 89)),
      supabase.from('metricas_cupones').select('*').gte('dia', restarDias(hoy, 89)),
      supabase.from('pedidos').select('*').order('creado_en', { ascending: false }).limit(8),
    ]).then(([d, p, c, r]) => {
      setDiario((d.data ?? []) as Diario[])
      setProductos((p.data ?? []) as ProductoDia[])
      setCupones((c.data ?? []) as CuponDia[])
      setRecientes((r.data ?? []) as Pedido[])
    })
  }, [hoy])

  const desde = restarDias(hoy, periodo - 1)
  const enPeriodo = useMemo(() => (diario ?? []).filter((d) => d.dia >= desde), [diario, desde])
  const deHoy = diario?.find((d) => d.dia === hoy)
  const suma = (k: keyof Diario) => enPeriodo.reduce((t, d) => t + Number(d[k] ?? 0), 0)
  const pedidosPeriodo = suma('pedidos')

  const grafica = useMemo(() => {
    const filas = []
    for (let i = periodo - 1; i >= 0; i--) {
      const dia = restarDias(hoy, i)
      const d = enPeriodo.find((x) => x.dia === dia)
      const fecha = new Date(dia + 'T12:00:00Z')
      filas.push({ dia, etiqueta: periodo === 7 ? DIAS[fecha.getUTCDay()] : `${fecha.getUTCDate()}/${fecha.getUTCMonth() + 1}`, ventas: d?.ventas ?? 0 })
    }
    return filas
  }, [enPeriodo, hoy, periodo])

  const meses = useMemo(() => {
    const m = new Map<string, { ventas: number; pedidos: number }>()
    for (const d of diario ?? []) {
      const k = d.dia.slice(0, 7)
      const v = m.get(k) ?? { ventas: 0, pedidos: 0 }
      m.set(k, { ventas: v.ventas + d.ventas, pedidos: v.pedidos + d.pedidos })
    }
    return [...m.entries()].sort((a, b) => b[0].localeCompare(a[0])).slice(0, 6)
  }, [diario])

  const top = useMemo(() => {
    const m = new Map<string, { nombre: string; unidades: number; ventas: number }>()
    for (const p of productos.filter((x) => x.dia >= desde)) {
      const v = m.get(p.nombre) ?? { nombre: p.nombre, unidades: 0, ventas: 0 }
      m.set(p.nombre, { nombre: p.nombre, unidades: v.unidades + p.unidades, ventas: v.ventas + p.ventas })
    }
    return [...m.values()].sort((a, b) => b.unidades - a.unidades).slice(0, 8)
  }, [productos, desde])

  const usoCupones = useMemo(() => {
    const m = new Map<string, { usos: number; descuento: number }>()
    for (const c of cupones.filter((x) => x.dia >= desde)) {
      const v = m.get(c.cupon_codigo) ?? { usos: 0, descuento: 0 }
      m.set(c.cupon_codigo, { usos: v.usos + c.usos, descuento: v.descuento + c.descuento_total })
    }
    return [...m.entries()].sort((a, b) => b[1].usos - a[1].usos)
  }, [cupones, desde])

  if (!diario) return <Cargando />

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-serif text-3xl font-bold">Resumen del negocio</h1>
        <div className="flex gap-1 rounded-full bg-marfil p-1 ring-1 ring-carbon/10">
          {([7, 30, 90] as const).map((n) => (
            <button key={n} onClick={() => setPeriodo(n)} className={`rounded-full px-3 py-1 text-sm ${periodo === n ? 'bg-carbon text-crema' : ''}`}>
              {n} días
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi titulo="Ventas de hoy" valor={pesos(deHoy?.ventas ?? 0)} nota={`${deHoy?.pedidos ?? 0} pedidos`} />
        <Kpi titulo={`Pedidos · ${periodo} días`} valor={String(pedidosPeriodo)} nota={pesos(suma('ventas'))} />
        <Kpi titulo="Ticket promedio" valor={pesos(pedidosPeriodo ? suma('ventas') / pedidosPeriodo : 0)} />
        <Kpi titulo="Cupones usados" valor={String(suma('pedidos_con_cupon'))} nota={`${pesos(suma('descuentos'))} en descuentos`} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <section className="tarjeta p-4 lg:col-span-2">
          <h2 className="titulo-seccion">Ventas por día</h2>
          <div className="mt-4 h-64">
            <ResponsiveContainer>
              <BarChart data={grafica}>
                <CartesianGrid vertical={false} stroke="#1a1a1a1a" />
                <XAxis dataKey="etiqueta" tickLine={false} axisLine={false} fontSize={12} interval="preserveStartEnd" />
                <YAxis tickFormatter={(v) => `${Math.round(v / 1000)}k`} tickLine={false} axisLine={false} fontSize={12} width={40} />
                <Tooltip formatter={(v) => pesos(Number(v))} labelFormatter={(_l, p) => p?.[0]?.payload?.dia ?? ''} />
                <Bar dataKey="ventas" fill="#1A1A1A" radius={[4, 4, 0, 0]} activeBar={{ fill: '#FF5733' }} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
        <section className="tarjeta p-4">
          <h2 className="titulo-seccion">Más vendidos</h2>
          <ol className="mt-3 space-y-2">
            {top.map((t) => (
              <li key={t.nombre} className="flex justify-between text-sm">
                <span>{t.nombre}</span>
                <span className="font-semibold">{t.unidades}</span>
              </li>
            ))}
            {!top.length && <p className="text-sm text-tinta">Todavía no hay ventas en este periodo.</p>}
          </ol>
        </section>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <section className="tarjeta p-4">
          <h2 className="titulo-seccion">Ventas por mes</h2>
          <table className="mt-3 w-full text-sm">
            <tbody>
              {meses.map(([mes, v]) => (
                <tr key={mes} className="border-b border-carbon/10 last:border-0">
                  <td className="py-1.5">{new Date(mes + '-15').toLocaleDateString('es-CO', { month: 'long', year: 'numeric' })}</td>
                  <td className="text-right">{v.pedidos} pedidos</td>
                  <td className="text-right font-semibold">{pesos(v.ventas)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <section className="tarjeta p-4">
          <h2 className="titulo-seccion">Domicilios</h2>
          <p className="mt-3 text-sm">Cobrado en domicilios: <strong>{pesos(suma('domicilios'))}</strong></p>
          <p className="text-sm">Recargo por hora pico: <strong>{pesos(suma('recargo_hora_pico'))}</strong></p>
        </section>
        <section className="tarjeta p-4">
          <h2 className="titulo-seccion">Uso de cupones</h2>
          <ul className="mt-3 space-y-1 text-sm">
            {usoCupones.map(([codigo, v]) => (
              <li key={codigo} className="flex justify-between">
                <span>{codigo}</span>
                <span>
                  {v.usos} usos · −{pesos(v.descuento)}
                </span>
              </li>
            ))}
            {!usoCupones.length && <p className="text-tinta">Sin cupones usados en este periodo.</p>}
          </ul>
        </section>
      </div>

      <section className="tarjeta p-4">
        <h2 className="titulo-seccion">Pedidos recientes</h2>
        <table className="mt-3 w-full text-sm">
          <thead className="text-left text-xs uppercase tracking-wider text-tinta">
            <tr>
              <th className="py-1">Pedido</th>
              <th>Hora</th>
              <th>Cliente</th>
              <th className="text-right">Total</th>
              <th className="text-right">Estado</th>
            </tr>
          </thead>
          <tbody>
            {recientes.map((p) => (
              <tr key={p.id} className="border-t border-carbon/10">
                <td className="py-1.5">#{p.numero}</td>
                <td>{horaCorta(p.creado_en)}</td>
                <td>{p.cliente_nombre}</td>
                <td className="text-right">{pesos(p.total)}</td>
                <td className="text-right">{ESTADOS.find((e) => e.valor === p.estado)?.nombre}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  )
}
