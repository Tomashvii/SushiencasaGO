import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'
import { useAuth } from '../lib/auth'
import Cargando from './Cargando'

export default function RutaProtegida({ roles, children }: { roles: ('cocina' | 'admin')[]; children: ReactNode }) {
  const { cargando, sesion, rol, salir } = useAuth()
  const ubicacion = useLocation()
  if (cargando) return <Cargando />
  if (!sesion) return <Navigate to={`/login?volver=${encodeURIComponent(ubicacion.pathname)}`} replace />
  if (!rol || !roles.includes(rol)) {
    return (
      <div className="mx-auto max-w-md p-8 text-center">
        <p className="font-serif text-xl">Tu usuario no tiene acceso a esta sección.</p>
        <p className="mt-2 text-sm text-carbon/70">Pídele al administrador que te asigne el rol de cocina o administrador.</p>
        <button className="boton-borde mt-6" onClick={salir}>
          Cerrar sesión
        </button>
      </div>
    )
  }
  return <>{children}</>
}
