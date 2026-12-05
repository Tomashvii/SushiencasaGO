import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import Encabezado from '../components/Encabezado'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/auth'

export default function Login() {
  const [correo, setCorreo] = useState('')
  const [clave, setClave] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [entrando, setEntrando] = useState(false)
  const [params] = useSearchParams()
  const navegar = useNavigate()
  const { sesion, rol } = useAuth()

  useEffect(() => {
    if (sesion && rol) navegar(params.get('volver') || (rol === 'admin' ? '/admin' : '/cocina'), { replace: true })
  }, [sesion, rol, navegar, params])

  const entrar = async (e: FormEvent) => {
    e.preventDefault()
    setEntrando(true)
    setError(null)
    const { error } = await supabase.auth.signInWithPassword({ email: correo.trim(), password: clave })
    if (error) setError('Correo o contraseña incorrectos.')
    setEntrando(false)
  }

  return (
    <div className="min-h-dvh">
      <Encabezado compacto />
      <form onSubmit={entrar} className="tarjeta mx-auto mt-10 max-w-sm space-y-4 p-6">
        <h1 className="font-serif text-2xl font-bold">Ingreso del equipo</h1>
        <p className="text-sm font-light text-tinta">Cocina y administración de Sushi en Casa.</p>
        <div>
          <label className="etiqueta" htmlFor="correo">
            Correo
          </label>
          <input id="correo" className="campo" type="email" autoComplete="username" required value={correo} onChange={(e) => setCorreo(e.target.value)} />
        </div>
        <div>
          <label className="etiqueta" htmlFor="clave">
            Contraseña
          </label>
          <input id="clave" className="campo" type="password" autoComplete="current-password" required value={clave} onChange={(e) => setClave(e.target.value)} />
        </div>
        {error && <p className="text-sm text-coral-oscuro">{error}</p>}
        <button className="boton-coral w-full" disabled={entrando}>
          {entrando ? 'Entrando…' : 'Entrar'}
        </button>
      </form>
    </div>
  )
}
