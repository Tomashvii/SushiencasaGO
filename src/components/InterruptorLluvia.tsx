import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

type Estado = { activo: boolean; hasta: string | null; nombre: string; multiplicador: number }

const HORAS = [1, 2, 3, 4]

function vigente(e: Estado | null): boolean {
  return !!e && e.activo && (!e.hasta || Date.parse(e.hasta) > Date.now())
}

function hora(iso: string): string {
  return new Date(iso).toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit', timeZone: 'America/Bogota' })
}

/**
 * Botón de la tablet de cocina para prender el recargo por lluvia.
 * Se apaga solo a la hora elegida. Las horas pico no se tocan aquí: son automáticas.
 */
export default function InterruptorLluvia() {
  const [estado, setEstado] = useState<Estado | null>(null)
  const [horas, setHoras] = useState(2)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [, setReloj] = useState(0)

  const cargar = useCallback(async () => {
    const { data } = await supabase
      .from('config_domicilio')
      .select('recargo_manual_activo, recargo_manual_hasta, recargo_manual_nombre, recargo_manual_multiplicador')
      .eq('id', 1)
      .single()
    if (data)
      setEstado({
        activo: data.recargo_manual_activo,
        hasta: data.recargo_manual_hasta,
        nombre: data.recargo_manual_nombre || 'Lluvia',
        multiplicador: Number(data.recargo_manual_multiplicador),
      })
  }, [])

  useEffect(() => {
    cargar()
    // Revisa cada minuto: se apaga solo y el admin también puede cambiarlo.
    const t = setInterval(() => {
      setReloj((r) => r + 1)
      cargar()
    }, 60_000)
    return () => clearInterval(t)
  }, [cargar])

  const cambiar = async (activo: boolean) => {
    setGuardando(true)
    setError(null)
    const { error: e } = await supabase.rpc('cambiar_recargo_lluvia', { p_activo: activo, p_horas: horas })
    if (e) setError('No se pudo cambiar. Revisa la conexión e intenta de nuevo.')
    await cargar()
    setGuardando(false)
  }

  if (!estado) return null
  const activo = vigente(estado)
  const porcentaje = Math.round((estado.multiplicador - 1) * 100)

  return (
    <div
      className={`mx-4 mt-3 flex flex-wrap items-center gap-3 rounded-2xl px-4 py-3 ${activo ? 'bg-carbon text-crema' : 'tarjeta'}`}
      aria-live="polite"
    >
      <span className="text-2xl" aria-hidden>
        {activo ? '🌧️' : '☀️'}
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-medium">
          {activo ? `Tarifa por ${estado.nombre.toLowerCase()} activa` : `Tarifa por ${estado.nombre.toLowerCase()} apagada`}
        </p>
        <p className={`text-sm font-light ${activo ? 'text-crema/80' : 'text-tinta'}`}>
          {activo
            ? `El domicilio sube ${porcentaje}%${estado.hasta ? ` y se apaga sola a las ${hora(estado.hasta)}` : ''}`
            : 'Actívala si está lloviendo'}
          <span className="block">Las horas pico se cobran solas.</span>
        </p>
        {error && <p className="mt-1 text-sm text-coral">{error}</p>}
      </div>
      {activo ? (
        <button className="boton-coral py-2.5" disabled={guardando} onClick={() => cambiar(false)}>
          {guardando ? 'Guardando…' : 'Apagar'}
        </button>
      ) : (
        <div className="flex items-center gap-2">
          <label className="sr-only" htmlFor="horas-lluvia">
            Durante cuántas horas
          </label>
          <select id="horas-lluvia" className="campo w-auto py-2.5" value={horas} onChange={(e) => setHoras(Number(e.target.value))}>
            {HORAS.map((h) => (
              <option key={h} value={h}>
                {h} {h === 1 ? 'hora' : 'horas'}
              </option>
            ))}
          </select>
          <button className="boton-coral py-2.5" disabled={guardando} onClick={() => cambiar(true)}>
            {guardando ? 'Guardando…' : '🌧️ Activar'}
          </button>
        </div>
      )}
    </div>
  )
}
