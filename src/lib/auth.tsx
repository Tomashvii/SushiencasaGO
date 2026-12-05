import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabase'

type Rol = 'cocina' | 'admin'
type EstadoAuth = { cargando: boolean; sesion: Session | null; rol: Rol | null; nombre: string; salir: () => Promise<void> }

const Contexto = createContext<EstadoAuth>({ cargando: true, sesion: null, rol: null, nombre: '', salir: async () => {} })

export function ProveedorAuth({ children }: { children: ReactNode }) {
  const [sesion, setSesion] = useState<Session | null>(null)
  const [perfil, setPerfil] = useState<{ rol: Rol; nombre: string } | null>(null)
  const [cargando, setCargando] = useState(true)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSesion(data.session)
      if (!data.session) setCargando(false)
    })
    const { data } = supabase.auth.onAuthStateChange((_evento, s) => setSesion(s))
    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!sesion) {
      setPerfil(null)
      return
    }
    setCargando(true)
    supabase
      .from('perfiles')
      .select('rol, nombre')
      .eq('id', sesion.user.id)
      .maybeSingle()
      .then(({ data }) => {
        setPerfil(data as { rol: Rol; nombre: string } | null)
        setCargando(false)
      })
  }, [sesion])

  const salir = async () => {
    await supabase.auth.signOut()
  }

  return (
    <Contexto.Provider value={{ cargando, sesion, rol: perfil?.rol ?? null, nombre: perfil?.nombre ?? '', salir }}>{children}</Contexto.Provider>
  )
}

export const useAuth = () => useContext(Contexto)
