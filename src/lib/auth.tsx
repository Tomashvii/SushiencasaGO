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

  // Depende del id del usuario, no del objeto de sesión: Supabase renueva el token cada hora
  // y, si se recargara el perfil, la tablet de cocina se desmontaría y perdería el sonido.
  const usuarioId = sesion?.user.id ?? null
  useEffect(() => {
    if (!usuarioId) {
      setPerfil(null)
      return
    }
    let vigente = true
    setCargando(true)
    supabase
      .from('perfiles')
      .select('rol, nombre')
      .eq('id', usuarioId)
      .maybeSingle()
      .then(({ data }) => {
        if (!vigente) return
        setPerfil(data as { rol: Rol; nombre: string } | null)
        setCargando(false)
      })
    return () => {
      vigente = false
    }
  }, [usuarioId])

  const salir = async () => {
    await supabase.auth.signOut()
  }

  return (
    <Contexto.Provider value={{ cargando, sesion, rol: perfil?.rol ?? null, nombre: perfil?.nombre ?? '', salir }}>{children}</Contexto.Provider>
  )
}

export const useAuth = () => useContext(Contexto)
