import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router'
import Menu from './pages/Menu'
import RutaProtegida from './components/RutaProtegida'
import Cargando from './components/Cargando'

// La cocina y el panel se cargan aparte para que el menú del cliente sea liviano.
const Carrito = lazy(() => import('./pages/Carrito'))
const Confirmacion = lazy(() => import('./pages/Confirmacion'))
const Login = lazy(() => import('./pages/Login'))
const Cocina = lazy(() => import('./pages/Cocina'))
const AdminLayout = lazy(() => import('./pages/admin/AdminLayout'))
const Resumen = lazy(() => import('./pages/admin/Resumen'))
const Platos = lazy(() => import('./pages/admin/Platos'))
const Adiciones = lazy(() => import('./pages/admin/Adiciones'))
const Cupones = lazy(() => import('./pages/admin/Cupones'))
const Tarifas = lazy(() => import('./pages/admin/Tarifas'))
const Pedidos = lazy(() => import('./pages/admin/Pedidos'))

export default function App() {
  return (
    <Suspense fallback={<Cargando />}>
      <Routes>
        <Route path="/" element={<Menu />} />
        <Route path="/carrito" element={<Carrito />} />
        <Route path="/pedido/:numero" element={<Confirmacion />} />
        <Route path="/login" element={<Login />} />
        <Route
          path="/cocina"
          element={
            <RutaProtegida roles={['cocina', 'admin']}>
              <Cocina />
            </RutaProtegida>
          }
        />
        <Route
          path="/admin"
          element={
            <RutaProtegida roles={['admin']}>
              <AdminLayout />
            </RutaProtegida>
          }
        >
          <Route index element={<Resumen />} />
          <Route path="platos" element={<Platos />} />
          <Route path="adiciones" element={<Adiciones />} />
          <Route path="cupones" element={<Cupones />} />
          <Route path="tarifas" element={<Tarifas />} />
          <Route path="pedidos" element={<Pedidos />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  )
}
