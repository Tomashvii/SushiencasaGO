import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import type { Adicion } from '../../lib/tipos'
import Cargando from '../../components/Cargando'

export default function Adiciones() {
  const [lista, setLista] = useState<Adicion[] | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)

  const cargar = useCallback(async () => {
    const { data } = await supabase.from('adiciones').select('*').eq('eliminado', false).order('tipo').order('orden')
    setLista((data ?? []) as Adicion[])
  }, [])
  useEffect(() => {
    cargar()
  }, [cargar])

  const actualizar = async (id: string, cambios: Partial<Adicion>) => {
    setLista((l) => l?.map((a) => (a.id === id ? { ...a, ...cambios } : a)) ?? null)
    const { error } = await supabase.from('adiciones').update(cambios).eq('id', id)
    setAviso(error ? `No se pudo guardar: ${error.message}` : 'Guardado')
    setTimeout(() => setAviso(null), 2000)
  }

  const crear = async (tipo: 'extra' | 'salsa') => {
    await supabase.from('adiciones').insert({ nombre: tipo === 'salsa' ? 'Nueva salsa' : 'Nueva adición', tipo, precio: 0, orden: 50 })
    cargar()
  }

  const eliminar = async (a: Adicion) => {
    if (!confirm(`¿Eliminar "${a.nombre}"?`)) return
    await supabase.from('adiciones').update({ eliminado: true, visible: false }).eq('id', a.id)
    cargar()
  }

  if (!lista) return <Cargando />

  const seccion = (tipo: 'extra' | 'salsa', titulo: string) => (
    <section>
      <div className="flex items-center justify-between">
        <h2 className="titulo-seccion flex-1">{titulo}</h2>
        <button className="ml-4 text-sm underline" onClick={() => crear(tipo)}>
          Agregar
        </button>
      </div>
      <div className="mt-3 divide-y divide-carbon/10 overflow-hidden rounded-2xl bg-marfil ring-1 ring-carbon/10">
        {lista
          .filter((a) => a.tipo === tipo)
          .map((a) => (
            <div key={a.id} className="grid items-center gap-3 p-3 sm:grid-cols-[1fr_1fr_120px_auto_auto]">
              <input className="campo py-2" defaultValue={a.nombre} onBlur={(e) => e.target.value !== a.nombre && actualizar(a.id, { nombre: e.target.value })} aria-label="Nombre" />
              <input
                className="campo py-2"
                defaultValue={a.descripcion}
                placeholder="Descripción"
                onBlur={(e) => e.target.value !== a.descripcion && actualizar(a.id, { descripcion: e.target.value })}
                aria-label="Descripción"
              />
              <input
                className="campo py-2"
                type="number"
                min={0}
                step={500}
                defaultValue={a.precio}
                onBlur={(e) => Number(e.target.value) !== a.precio && actualizar(a.id, { precio: Number(e.target.value) })}
                aria-label="Precio"
              />
              <label className="flex items-center gap-1 text-sm">
                <input type="checkbox" className="accent-coral" checked={a.visible} onChange={() => actualizar(a.id, { visible: !a.visible })} />
                Disponible
              </label>
              <button className="text-sm text-coral-oscuro underline" onClick={() => eliminar(a)}>
                Eliminar
              </button>
            </div>
          ))}
      </div>
    </section>
  )

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="font-serif text-3xl font-bold">Adiciones y salsas</h1>
        {aviso && <span className="text-sm text-tinta">{aviso}</span>}
      </div>
      <p className="text-sm text-tinta">
        Los cambios se guardan al salir de cada campo. Precio 0 = incluida. Desmarca "Disponible" para ocultarla del menú sin borrarla. Qué platos
        la ofrecen se elige en Platos.
      </p>
      {seccion('extra', 'Adiciones')}
      {seccion('salsa', 'Salsas')}
    </div>
  )
}
