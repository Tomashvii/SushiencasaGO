import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { supabase } from '../../lib/supabase'
import { pesos, fechaCorta } from '../../lib/formato'
import type { Cupon } from '../../lib/tipos'
import Cargando from '../../components/Cargando'

type Borrador = Omit<Cupon, 'id' | 'usos'> & { id?: string }
const nuevo = (): Borrador => ({
  codigo: '',
  descripcion: '',
  tipo: 'porcentaje',
  valor: 10,
  vigente_desde: null,
  vigente_hasta: null,
  usos_maximos: null,
  activo: true,
  incluye_domicilio: false,
})

// datetime-local ↔ ISO en hora de Bogotá
const aLocal = (iso: string | null) => (iso ? new Date(Date.parse(iso) - 5 * 3600e3).toISOString().slice(0, 16) : '')
const aIso = (local: string) => (local ? new Date(local + ':00-05:00').toISOString() : null)

export default function Cupones() {
  const [lista, setLista] = useState<Cupon[] | null>(null)
  const [editando, setEditando] = useState<Borrador | null>(null)
  const [error, setError] = useState<string | null>(null)

  const cargar = useCallback(async () => {
    const { data } = await supabase.from('cupones').select('*').order('creado_en', { ascending: false })
    setLista((data ?? []) as Cupon[])
  }, [])
  useEffect(() => {
    cargar()
  }, [cargar])

  const guardar = async (e: FormEvent) => {
    e.preventDefault()
    if (!editando) return
    const { id, ...datos } = editando
    const fila = { ...datos, codigo: datos.codigo.trim().toUpperCase().replace(/\s+/g, '') }
    const { error } = id ? await supabase.from('cupones').update(fila).eq('id', id) : await supabase.from('cupones').insert(fila)
    if (error) return setError(error.message.includes('duplicate') ? 'Ya existe un cupón con ese código.' : error.message)
    setEditando(null)
    setError(null)
    cargar()
  }

  const estado = (c: Cupon) => {
    const ahora = Date.now()
    if (!c.activo) return 'Inactivo'
    if (c.vigente_hasta && Date.parse(c.vigente_hasta) < ahora) return 'Vencido'
    if (c.vigente_desde && Date.parse(c.vigente_desde) > ahora) return 'Programado'
    if (c.usos_maximos !== null && c.usos >= c.usos_maximos) return 'Agotado'
    return 'Activo'
  }

  if (!lista) return <Cargando />

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="font-serif text-3xl font-bold">Cupones</h1>
        <button className="boton-coral" onClick={() => setEditando(nuevo())}>
          Crear cupón
        </button>
      </div>
      <div className="overflow-x-auto rounded-2xl bg-marfil ring-1 ring-carbon/10">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="text-left text-xs uppercase tracking-wider text-tinta">
            <tr>
              <th className="p-3">Código</th>
              <th>Descuento</th>
              <th>Vigencia</th>
              <th>Usos</th>
              <th>Estado</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {lista.map((c) => (
              <tr key={c.id} className="border-t border-carbon/10">
                <td className="p-3">
                  <p className="font-semibold">{c.codigo}</p>
                  <p className="text-xs text-tinta">{c.descripcion}</p>
                </td>
                <td>
                  {c.tipo === 'porcentaje' ? `${c.valor}%` : pesos(c.valor)}
                  {c.incluye_domicilio && <span className="text-xs text-tinta"> (incluye domicilio)</span>}
                </td>
                <td>
                  {c.vigente_desde ? fechaCorta(c.vigente_desde) : 'Ya'} – {c.vigente_hasta ? fechaCorta(c.vigente_hasta) : 'sin fin'}
                </td>
                <td>
                  {c.usos}
                  {c.usos_maximos !== null && ` / ${c.usos_maximos}`}
                </td>
                <td>{estado(c)}</td>
                <td className="pr-3 text-right">
                  <button className="underline" onClick={() => setEditando({ ...c })}>
                    Editar
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {editando && (
        <div className="fixed inset-0 z-[1000] grid place-items-center bg-carbon/60 p-4" onClick={() => setEditando(null)}>
          <form onSubmit={guardar} onClick={(e) => e.stopPropagation()} className="w-full max-w-lg space-y-4 rounded-3xl bg-crema p-6">
            <h2 className="font-serif text-2xl font-bold">{editando.id ? 'Editar cupón' : 'Nuevo cupón'}</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="etiqueta">Código</label>
                <input className="campo uppercase" required value={editando.codigo} onChange={(e) => setEditando({ ...editando, codigo: e.target.value.toUpperCase() })} />
              </div>
              <div>
                <label className="etiqueta">Tipo</label>
                <select className="campo" value={editando.tipo} onChange={(e) => setEditando({ ...editando, tipo: e.target.value as Cupon['tipo'] })}>
                  <option value="porcentaje">Porcentaje</option>
                  <option value="fijo">Valor fijo</option>
                </select>
              </div>
              <div>
                <label className="etiqueta">{editando.tipo === 'porcentaje' ? 'Porcentaje (%)' : 'Valor (COP)'}</label>
                <input
                  className="campo"
                  type="number"
                  min={1}
                  max={editando.tipo === 'porcentaje' ? 100 : undefined}
                  required
                  value={editando.valor}
                  onChange={(e) => setEditando({ ...editando, valor: Number(e.target.value) })}
                />
              </div>
              <div>
                <label className="etiqueta">Usos máximos</label>
                <input
                  className="campo"
                  type="number"
                  min={1}
                  placeholder="Sin límite"
                  value={editando.usos_maximos ?? ''}
                  onChange={(e) => setEditando({ ...editando, usos_maximos: e.target.value ? Number(e.target.value) : null })}
                />
              </div>
              <div>
                <label className="etiqueta">Desde</label>
                <input className="campo" type="datetime-local" value={aLocal(editando.vigente_desde)} onChange={(e) => setEditando({ ...editando, vigente_desde: aIso(e.target.value) })} />
              </div>
              <div>
                <label className="etiqueta">Hasta</label>
                <input className="campo" type="datetime-local" value={aLocal(editando.vigente_hasta)} onChange={(e) => setEditando({ ...editando, vigente_hasta: aIso(e.target.value) })} />
              </div>
              <div className="sm:col-span-2">
                <label className="etiqueta">Descripción</label>
                <input className="campo" value={editando.descripcion} onChange={(e) => setEditando({ ...editando, descripcion: e.target.value })} />
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" className="accent-coral" checked={editando.activo} onChange={(e) => setEditando({ ...editando, activo: e.target.checked })} />
                Activo
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="accent-coral"
                  checked={editando.incluye_domicilio}
                  onChange={(e) => setEditando({ ...editando, incluye_domicilio: e.target.checked })}
                />
                Descuenta también el domicilio
              </label>
            </div>
            {error && <p className="text-sm text-coral-oscuro">{error}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" className="boton-borde" onClick={() => setEditando(null)}>
                Cancelar
              </button>
              <button className="boton-coral">Guardar</button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
