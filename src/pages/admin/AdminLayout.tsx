import { NavLink, Outlet, Link } from 'react-router'
import Logo from '../../components/Logo'
import { useAuth } from '../../lib/auth'

const ENLACES = [
  { a: '/admin', texto: 'Resumen', fin: true },
  { a: '/admin/pedidos', texto: 'Pedidos' },
  { a: '/admin/platos', texto: 'Platos' },
  { a: '/admin/adiciones', texto: 'Adiciones y salsas' },
  { a: '/admin/cupones', texto: 'Cupones' },
  { a: '/admin/tarifas', texto: 'Tarifas de domicilio' },
]

export default function AdminLayout() {
  const { salir, nombre } = useAuth()
  return (
    <div className="min-h-dvh md:flex">
      <aside className="bg-carbon text-crema md:sticky md:top-0 md:h-dvh md:w-60 md:shrink-0">
        <div className="flex items-center justify-between p-4 md:block">
          <Link to="/admin">
            <Logo className="h-12 w-auto md:h-24" />
          </Link>
          <button onClick={salir} className="text-sm underline md:hidden">
            Salir
          </button>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-3 pb-3 md:flex-col md:px-3" aria-label="Panel de administración">
          {ENLACES.map((e) => (
            <NavLink
              key={e.a}
              to={e.a}
              end={e.fin}
              className={({ isActive }) =>
                `shrink-0 rounded-lg px-3 py-2 text-sm transition ${isActive ? 'bg-coral text-carbon' : 'hover:bg-carbon-suave'}`
              }
            >
              {e.texto}
            </NavLink>
          ))}
          <Link to="/cocina" className="shrink-0 rounded-lg px-3 py-2 text-sm hover:bg-carbon-suave">
            Tablet de cocina ↗
          </Link>
          <Link to="/" className="shrink-0 rounded-lg px-3 py-2 text-sm hover:bg-carbon-suave">
            Ver menú del cliente ↗
          </Link>
        </nav>
        <div className="hidden p-4 text-xs text-crema/70 md:absolute md:bottom-0 md:block">
          {nombre && <p className="mb-2">{nombre}</p>}
          <button onClick={salir} className="underline">
            Cerrar sesión
          </button>
        </div>
      </aside>
      <main className="min-w-0 flex-1 p-4 md:p-8">
        <Outlet />
      </main>
    </div>
  )
}
