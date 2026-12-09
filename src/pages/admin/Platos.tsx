import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { supabase } from '../../lib/supabase'
import { pesos, urlPublica } from '../../lib/formato'
import type { Adicion, Categoria, Producto } from '../../lib/tipos'
import Cargando from '../../components/Cargando'

type Borrador = Omit<Producto, 'id' | 'adiciones'> & { id?: string; adiciones: string[] }

const vacio = (categoria_id: string): Borrador => ({
  categoria_id,
  nombre: '',
  descripcion: '',
  precio: 0,
  foto_url: null,
  visible: true,
  eliminado: false,
  orden: 99,
  adiciones: [],
})

async function subirFoto(archivo: File): Promise<string> {
  const ext = archivo.name.split('.').pop()?.toLowerCase() || 'jpg'
  const ruta = `platos/${crypto.randomUUID()}.${ext}`
  const { error } = await supabase.storage.from('menu').upload(ruta, archivo, { cacheControl: '31536000', contentType: archivo.type })
  if (error) throw error
  return supabase.storage.from('menu').getPublicUrl(ruta).data.publicUrl
}

export default function Platos() {
  const [categorias, setCategorias] = useState<Categoria[]>([])
  const [productos, setProductos] = useState<Producto[] | null>(null)
  const [adiciones, setAdiciones] = useState<Adicion[]>([])
  const [editando, setEditando] = useState<Borrador | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const cargar = useCallback(async () => {
    const [c, p, a] = await Promise.all([
      supabase.from('categorias').select('*').order('orden'),
      supabase.from('productos').select('*, producto_adiciones(adicion_id)').eq('eliminado', false).order('orden'),
      supabase.from('adiciones').select('*').eq('eliminado', false).order('orden'),
    ])
    setCategorias((c.data ?? []) as Categoria[])
    setAdiciones((a.data ?? []) as Adicion[])
    setProductos(
      (p.data ?? []).map(({ producto_adiciones, ...x }) => ({ ...x, adiciones: (producto_adiciones as { adicion_id: string }[]).map((r) => r.adicion_id) })) as Producto[],
    )
  }, [])

  useEffect(() => {
    cargar()
  }, [cargar])

  const alternarVisible = async (p: Producto) => {
    await supabase.from('productos').update({ visible: !p.visible }).eq('id', p.id)
    cargar()
  }

  const eliminar = async (p: Producto) => {
    if (!confirm(`¿Eliminar "${p.nombre}" del menú? Los pedidos anteriores lo conservan.`)) return
    await supabase.from('productos').update({ eliminado: true, visible: false }).eq('id', p.id)
    cargar()
  }

  const guardar = async (e: FormEvent) => {
    e.preventDefault()
    if (!editando) return
    setGuardando(true)
    setError(null)
    try {
      const { id, adiciones: ids, ...datos } = editando
      let productoId = id
      if (id) {
        const { error } = await supabase.from('productos').update(datos).eq('id', id)
        if (error) throw error
      } else {
        const { data, error } = await supabase.from('productos').insert(datos).select('id').single()
        if (error) throw error
        productoId = data.id
      }
      await supabase.from('producto_adiciones').delete().eq('producto_id', productoId!)
      if (ids.length) {
        const { error } = await supabase.from('producto_adiciones').insert(ids.map((adicion_id) => ({ producto_id: productoId, adicion_id })))
        if (error) throw error
      }
      setEditando(null)
      cargar()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setGuardando(false)
    }
  }

  if (!productos) return <Cargando />

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-serif text-3xl font-bold">Platos</h1>
        <button className="boton-coral" onClick={() => setEditando(vacio(categorias[0]?.id ?? ''))}>
          Agregar plato
        </button>
      </div>

      {categorias.map((c) => {
        const lista = productos.filter((p) => p.categoria_id === c.id)
        if (!lista.length) return null
        return (
          <section key={c.id}>
            <h2 className="titulo-seccion">{c.nombre}</h2>
            <div className="mt-3 divide-y divide-carbon/10 overflow-hidden rounded-2xl bg-marfil ring-1 ring-carbon/10">
              {lista.map((p) => (
                <div key={p.id} className={`flex items-center gap-3 p-3 ${p.visible ? '' : 'opacity-60'}`}>
                  {p.foto_url ? <img src={urlPublica(p.foto_url)} alt="" className="h-14 w-14 rounded-lg object-cover" /> : <div className="h-14 w-14 rounded-lg bg-papel" />}
                  <div className="min-w-0 flex-1">
                    <p className="break-words font-medium leading-tight">{p.nombre}</p>
                    <p className="text-sm font-semibold sm:hidden">{pesos(p.precio)}</p>
                    <p className="hidden truncate text-xs text-tinta sm:block">{p.descripcion}</p>
                  </div>
                  <span className="hidden w-24 text-right font-semibold sm:block">{pesos(p.precio)}</span>
                  <label className="flex items-center gap-1 text-xs">
                    <input type="checkbox" className="accent-coral" checked={p.visible} onChange={() => alternarVisible(p)} />
                    Visible
                  </label>
                  <button className="text-sm underline" onClick={() => setEditando({ ...p })}>
                    Editar
                  </button>
                  <button className="text-sm text-coral-oscuro underline" onClick={() => eliminar(p)}>
                    Eliminar
                  </button>
                </div>
              ))}
            </div>
          </section>
        )
      })}

      {editando && (
        <div className="fixed inset-0 z-[1000] grid place-items-center bg-carbon/60 p-4" onClick={() => setEditando(null)}>
          <form onSubmit={guardar} onClick={(e) => e.stopPropagation()} className="max-h-[92dvh] w-full max-w-xl space-y-4 overflow-y-auto rounded-3xl bg-crema p-6">
            <h2 className="font-serif text-2xl font-bold">{editando.id ? 'Editar plato' : 'Nuevo plato'}</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="etiqueta">Nombre</label>
                <input className="campo" required value={editando.nombre} onChange={(e) => setEditando({ ...editando, nombre: e.target.value })} />
              </div>
              <div>
                <label className="etiqueta">Categoría</label>
                <select className="campo" value={editando.categoria_id} onChange={(e) => setEditando({ ...editando, categoria_id: e.target.value })}>
                  {categorias.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nombre}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="etiqueta">Precio (COP)</label>
                <input
                  className="campo"
                  type="number"
                  min={0}
                  step={500}
                  required
                  value={editando.precio}
                  onChange={(e) => setEditando({ ...editando, precio: Number(e.target.value) })}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="etiqueta">Descripción</label>
                <textarea className="campo min-h-20" value={editando.descripcion} onChange={(e) => setEditando({ ...editando, descripcion: e.target.value })} />
              </div>
              <div className="sm:col-span-2">
                <label className="etiqueta">Foto</label>
                <div className="flex items-center gap-3">
                  {editando.foto_url && <img src={urlPublica(editando.foto_url)} alt="" className="h-16 w-16 rounded-lg object-cover" />}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/avif"
                    onChange={async (e) => {
                      const f = e.target.files?.[0]
                      if (!f) return
                      try {
                        setGuardando(true)
                        const url = await subirFoto(f)
                        setEditando((x) => (x ? { ...x, foto_url: url } : x))
                      } catch (err) {
                        setError((err as Error).message)
                      } finally {
                        setGuardando(false)
                      }
                    }}
                  />
                </div>
                <p className="mt-1 text-xs text-tinta">Usa fotos de menos de 300 KB (WebP o JPG) para que el menú cargue rápido.</p>
              </div>
              <div className="sm:col-span-2">
                <label className="etiqueta">Adiciones y salsas disponibles</label>
                <div className="flex flex-wrap gap-2">
                  {adiciones.map((a) => {
                    const activa = editando.adiciones.includes(a.id)
                    return (
                      <button
                        type="button"
                        key={a.id}
                        onClick={() =>
                          setEditando({ ...editando, adiciones: activa ? editando.adiciones.filter((x) => x !== a.id) : [...editando.adiciones, a.id] })
                        }
                        className={`rounded-full border px-3 py-1 text-sm ${activa ? 'border-coral bg-coral' : 'border-carbon/40'}`}
                      >
                        {a.nombre}
                      </button>
                    )
                  })}
                </div>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" className="accent-coral" checked={editando.visible} onChange={(e) => setEditando({ ...editando, visible: e.target.checked })} />
                Visible en el menú
              </label>
              <div>
                <label className="etiqueta">Orden</label>
                <input className="campo" type="number" value={editando.orden} onChange={(e) => setEditando({ ...editando, orden: Number(e.target.value) })} />
              </div>
            </div>
            {error && <p className="text-sm text-coral-oscuro">{error}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" className="boton-borde" onClick={() => setEditando(null)}>
                Cancelar
              </button>
              <button className="boton-coral" disabled={guardando}>
                {guardando ? 'Guardando…' : 'Guardar'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
