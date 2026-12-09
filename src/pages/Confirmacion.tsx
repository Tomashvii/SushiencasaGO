import { useEffect, useMemo } from 'react'
import { Link, useParams } from 'react-router'
import Encabezado from '../components/Encabezado'
import { pesos } from '../lib/formato'
import type { PedidoCreado } from '../lib/api'

const PASOS = [
  { emoji: '📲', titulo: 'Envía el mensaje', texto: 'Se abre WhatsApp con tu pedido ya escrito. Solo toca Enviar, sin cambiarlo.' },
  { emoji: '💬', titulo: 'Te respondemos', texto: 'Confirmamos tu pedido por el chat y te damos los datos de pago.' },
  { emoji: '📸', titulo: 'Paga y envía el comprobante', texto: 'Mándanos la foto del comprobante en el mismo chat.' },
  { emoji: '🍣', titulo: '¡A disfrutar!', texto: 'Preparamos tu sushi y te avisamos cuando el domiciliario vaya en camino 🛵.' },
]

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
        <h1 className="mt-4 font-serif text-3xl font-bold">{datos ? `¡Pedido #${numero} recibido!` : `Pedido #${numero}`}</h1>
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
            <ol className="mt-6 space-y-3 text-left" aria-label="Pasos para confirmar tu pedido">
              {PASOS.map((p, i) => (
                <li key={i} className="tarjeta flex items-start gap-3 p-3">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-coral text-lg" aria-hidden>
                    {p.emoji}
                  </span>
                  <span>
                    <span className="block font-medium">
                      {i + 1}. {p.titulo}
                    </span>
                    <span className="block text-sm font-light text-tinta">{p.texto}</span>
                  </span>
                </li>
              ))}
            </ol>
            <a href={datos.whatsapp_url} className="boton-coral mt-5 w-full py-4 text-base">
              Enviar mi pedido por WhatsApp
            </a>
            <p className="mt-2 text-xs font-light text-tinta">Tu pedido queda confirmado cuando te respondamos por WhatsApp.</p>
            <details className="mt-6 text-left">
              <summary className="cursor-pointer text-sm underline underline-offset-2">Ver el mensaje</summary>
              <pre className="mt-2 whitespace-pre-wrap rounded-xl bg-marfil p-4 font-sans text-sm">{datos.mensaje}</pre>
            </details>
          </>
        ) : (
          <p className="mt-3 font-light">
            Si ya enviaste el mensaje por WhatsApp, te responderemos por ese chat para confirmar tu pedido. Si no alcanzaste a enviarlo,
            escríbenos por WhatsApp con tu número de pedido.
          </p>
        )}
        <Link to="/" className="mt-8 inline-block text-sm underline underline-offset-4">
          Volver al menú
        </Link>
      </main>
    </div>
  )
}
