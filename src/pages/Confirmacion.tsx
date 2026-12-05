import { useEffect, useMemo } from 'react'
import { Link, useParams } from 'react-router'
import Encabezado from '../components/Encabezado'
import { pesos } from '../lib/formato'
import type { PedidoCreado } from '../lib/api'

export default function Confirmacion() {
  const { numero } = useParams()
  const datos = useMemo(() => {
    const crudo = sessionStorage.getItem(`pedido-${numero}`)
    return crudo ? (JSON.parse(crudo) as PedidoCreado & { total_mostrado: number | null; abierto?: boolean }) : null
  }, [numero])

  // Abre WhatsApp automáticamente una sola vez
  useEffect(() => {
    if (!datos || datos.abierto) return
    sessionStorage.setItem(`pedido-${numero}`, JSON.stringify({ ...datos, abierto: true }))
    const t = setTimeout(() => window.location.assign(datos.whatsapp_url), 900)
    return () => clearTimeout(t)
  }, [datos, numero])

  return (
    <div className="min-h-dvh">
      <Encabezado compacto />
      <main className="mx-auto max-w-lg px-4 py-10 text-center">
        <p className="text-5xl" aria-hidden>
          🍣
        </p>
        <h1 className="mt-4 font-serif text-3xl font-bold">¡Pedido #{numero} recibido!</h1>
        {datos ? (
          <>
            <p className="mt-3 font-light">
              Total {pesos(datos.total)} · Tiempo estimado {datos.tiempo_estimado_min} minutos
            </p>
            {datos.total_mostrado !== null && datos.total_mostrado !== datos.total && (
              <p className="mt-2 rounded-xl bg-marfil p-3 text-sm">
                El total se actualizó porque cambió la franja horaria del domicilio mientras completabas el pedido.
              </p>
            )}
            <p className="mt-6 font-light">Envía el mensaje de WhatsApp para que la cocina confirme tu pedido.</p>
            <a href={datos.whatsapp_url} className="boton-coral mt-4 w-full py-4 text-base">
              Abrir WhatsApp
            </a>
            <details className="mt-6 text-left">
              <summary className="cursor-pointer text-sm underline underline-offset-2">Ver el mensaje</summary>
              <pre className="mt-2 whitespace-pre-wrap rounded-xl bg-marfil p-4 font-sans text-sm">{datos.mensaje}</pre>
            </details>
          </>
        ) : (
          <p className="mt-3 font-light">La cocina ya tiene tu pedido.</p>
        )}
        <Link to="/" className="mt-8 inline-block text-sm underline underline-offset-4">
          Volver al menú
        </Link>
      </main>
    </div>
  )
}
