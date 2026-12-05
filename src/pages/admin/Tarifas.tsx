import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { pesos } from '../../lib/formato'
import MapaPin from '../../components/MapaPin'
import Cargando from '../../components/Cargando'
import type { ConfigDomicilio, TarifaFranja, TarifaRango } from '../../lib/tipos'
import {
  calcularDomicilio,
  dentroDeCobertura,
  distanciaRespaldo,
  franjaVigente,
  type GeoJSONCobertura,
} from '../../../supabase/functions/_shared/tarifa.ts'

const DIAS = ['D', 'L', 'M', 'X', 'J', 'V', 'S']
const NOMBRES_DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
const aLocal = (iso: string | null) => (iso ? new Date(Date.parse(iso) - 5 * 3600e3).toISOString().slice(0, 16) : '')
const aIso = (local: string) => (local ? new Date(local + ':00-05:00').toISOString() : null)
const ahoraLocal = () => aLocal(new Date().toISOString())

type Nuevo<T> = Omit<T, 'id'> & { id?: string }

function Guardar({ onClick, estado }: { onClick: () => void; estado: string | null }) {
  return (
    <div className="mt-4 flex items-center justify-end gap-3">
      {estado && <span className="text-sm text-tinta">{estado}</span>}
      <button className="boton-coral py-2" onClick={onClick}>
        Guardar
      </button>
    </div>
  )
}

export default function Tarifas() {
  const [config, setConfig] = useState<ConfigDomicilio | null>(null)
  const [rangos, setRangos] = useState<Nuevo<TarifaRango>[]>([])
  const [franjas, setFranjas] = useState<Nuevo<TarifaFranja>[]>([])
  const [festivos, setFestivos] = useState<{ fecha: string; nombre: string }[]>([])
  const [coberturaTexto, setCoberturaTexto] = useState('')
  const [estados, setEstados] = useState<Record<string, string | null>>({})
  const [sim, setSim] = useState<{ lat: number; lng: number } | null>(null)
  const [simFecha, setSimFecha] = useState(ahoraLocal())
  const [nuevoFestivo, setNuevoFestivo] = useState({ fecha: '', nombre: '' })

  const avisar = (seccion: string, texto: string | null) => {
    setEstados((e) => ({ ...e, [seccion]: texto }))
    if (texto) setTimeout(() => setEstados((e) => ({ ...e, [seccion]: null })), 3000)
  }

  const cargar = useCallback(async () => {
    const [c, r, f, fe] = await Promise.all([
      supabase.from('config_domicilio').select('*').eq('id', 1).single(),
      supabase.from('tarifa_rangos').select('*').order('km_desde'),
      supabase.from('tarifa_franjas').select('*').order('nombre'),
      supabase.from('festivos').select('*').order('fecha'),
    ])
    const cfg = c.data as ConfigDomicilio
    setConfig(cfg)
    setCoberturaTexto(cfg?.cobertura ? JSON.stringify(cfg.cobertura, null, 1) : '')
    setRangos(((r.data ?? []) as TarifaRango[]).map((x) => ({ ...x, km_desde: Number(x.km_desde), km_hasta: x.km_hasta === null ? null : Number(x.km_hasta) })))
    setFranjas(((f.data ?? []) as TarifaFranja[]).map((x) => ({ ...x, hora_inicio: x.hora_inicio.slice(0, 5), hora_fin: x.hora_fin.slice(0, 5) })))
    setFestivos((fe.data ?? []) as { fecha: string; nombre: string }[])
  }, [])

  useEffect(() => {
    cargar()
  }, [cargar])

  const coberturaParseada = useMemo(() => {
    if (!coberturaTexto.trim()) return { valor: null, error: null }
    try {
      const v = JSON.parse(coberturaTexto)
      if (!['Polygon', 'MultiPolygon', 'Feature', 'FeatureCollection'].includes(v?.type)) return { valor: null, error: 'Debe ser un GeoJSON de tipo Polygon, MultiPolygon, Feature o FeatureCollection.' }
      return { valor: v as GeoJSONCobertura, error: null }
    } catch {
      return { valor: null, error: 'El texto no es un JSON válido.' }
    }
  }, [coberturaTexto])

  const simulacion = useMemo(() => {
    if (!config || !sim || !rangos.length) return null
    const cfg = { ...config, cobertura: coberturaParseada.valor }
    const dentro = dentroDeCobertura(cfg.cobertura, sim.lat, sim.lng)
    const distancia = distanciaRespaldo(cfg, sim.lat, sim.lng)
    const fecha = new Date(aIso(simFecha) ?? Date.now())
    const franja = franjaVigente(fecha, franjas as TarifaFranja[], festivos.map((f) => f.fecha), cfg)
    const r = calcularDomicilio(distancia, cfg, rangos as TarifaRango[], franja)
    return { dentro, ...r }
  }, [config, sim, simFecha, rangos, franjas, festivos, coberturaParseada.valor])

  if (!config) return <Cargando />

  const guardarConfig = async (seccion: string, cambios: Partial<ConfigDomicilio>) => {
    const { error } = await supabase.from('config_domicilio').update(cambios).eq('id', 1)
    avisar(seccion, error ? `Error: ${error.message}` : 'Guardado')
    if (!error) setConfig({ ...config, ...cambios })
  }

  const guardarRangos = async () => {
    const ordenados = [...rangos].sort((a, b) => a.km_desde - b.km_desde)
    for (let i = 0; i < ordenados.length; i++) {
      const r = ordenados[i]
      if (r.km_hasta !== null && r.km_hasta <= r.km_desde) return avisar('rangos', `Revisa el rango ${i + 1}: "hasta" debe ser mayor que "desde".`)
      if (i > 0 && ordenados[i - 1].km_hasta !== null && Number(ordenados[i - 1].km_hasta) > r.km_desde)
        return avisar('rangos', `Los rangos ${i} y ${i + 1} se superponen.`)
    }
    if (!ordenados.length) return avisar('rangos', 'Debe haber al menos un rango: sin rangos no se puede cotizar el domicilio.')
    // Primero se guarda lo nuevo y solo después se borra lo que se quitó: si algo falla, nunca quedan las tarifas vacías.
    const { data: actuales } = await supabase.from('tarifa_rangos').select('id')
    const conservar = new Set(rangos.filter((r) => r.id).map((r) => r.id))
    const borrar = (actuales ?? []).map((r) => r.id).filter((id) => !conservar.has(id))
    const existentes = rangos.filter((r) => r.id)
    const nuevos = rangos.filter((r) => !r.id).map(({ id: _id, ...r }) => r)
    const e1 = existentes.length ? (await supabase.from('tarifa_rangos').upsert(existentes)).error : null
    const e2 = !e1 && nuevos.length ? (await supabase.from('tarifa_rangos').insert(nuevos)).error : null
    const e3 = !e1 && !e2 && borrar.length ? (await supabase.from('tarifa_rangos').delete().in('id', borrar)).error : null
    const error = e1 || e2 || e3
    avisar('rangos', error ? `Error: ${error.message}` : 'Guardado')
    cargar()
  }

  const guardarFranjas = async () => {
    const invalida = franjas.find((f) => !f.dias.length && !f.incluye_festivos)
    if (invalida) return avisar('franjas', `La franja "${invalida.nombre || 'sin nombre'}" no tiene días.`)
    const { data: actuales } = await supabase.from('tarifa_franjas').select('id')
    const conservar = new Set(franjas.filter((f) => f.id).map((f) => f.id))
    const borrar = (actuales ?? []).map((f) => f.id).filter((id) => !conservar.has(id))
    const existentes = franjas.filter((f) => f.id)
    const nuevas = franjas.filter((f) => !f.id).map(({ id: _id, ...f }) => f)
    const e1 = existentes.length ? (await supabase.from('tarifa_franjas').upsert(existentes)).error : null
    const e2 = !e1 && nuevas.length ? (await supabase.from('tarifa_franjas').insert(nuevas)).error : null
    const e3 = !e1 && !e2 && borrar.length ? (await supabase.from('tarifa_franjas').delete().in('id', borrar)).error : null
    const error = e1 || e2 || e3
    avisar('franjas', error ? `Error: ${error.message}` : 'Guardado')
    cargar()
  }

  const campoNumero = (etiqueta: string, clave: keyof ConfigDomicilio, paso = 1, ayuda?: string) => (
    <div>
      <label className="etiqueta">{etiqueta}</label>
      <input
        className="campo py-2"
        type="number"
        step={paso}
        min={0}
        value={Number(config[clave] ?? 0)}
        onChange={(e) => setConfig({ ...config, [clave]: Number(e.target.value) })}
      />
      {ayuda && <p className="mt-1 text-xs text-tinta">{ayuda}</p>}
    </div>
  )

  const manualVigente = config.recargo_manual_activo && (!config.recargo_manual_hasta || Date.parse(config.recargo_manual_hasta) > Date.now())

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-serif text-3xl font-bold">Tarifas de domicilio</h1>
        <p className="mt-1 text-sm text-tinta">
          Domicilio = tarifa del rango de km × multiplicador de la franja vigente (hora de Bogotá), redondeado hacia arriba y limitado entre el mínimo y el
          tope. Los precios del menú no cambian.
        </p>
      </div>

      <section className={`rounded-2xl p-5 ${manualVigente ? 'bg-coral/20 ring-2 ring-coral' : 'tarjeta'}`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-serif text-xl font-bold">Recargo manual {manualVigente && '· ACTIVO'}</h2>
            <p className="text-sm text-tinta">Para lluvia, alta demanda o eventos. Se apaga solo a la hora que elijas.</p>
          </div>
          <button
            className={manualVigente ? 'boton-borde' : 'boton-coral'}
            onClick={() =>
              guardarConfig('manual', {
                recargo_manual_activo: !manualVigente,
                recargo_manual_hasta: manualVigente ? null : config.recargo_manual_hasta && Date.parse(config.recargo_manual_hasta) > Date.now() ? config.recargo_manual_hasta : new Date(Date.now() + 2 * 3600e3).toISOString(),
              })
            }
          >
            {manualVigente ? 'Apagar recargo' : 'Activar recargo'}
          </button>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-4">
          <div>
            <label className="etiqueta">Nombre</label>
            <input className="campo py-2" value={config.recargo_manual_nombre} onChange={(e) => setConfig({ ...config, recargo_manual_nombre: e.target.value })} />
          </div>
          {campoNumero('Multiplicador', 'recargo_manual_multiplicador', 0.05)}
          {campoNumero('Factor de tiempo', 'recargo_manual_factor_tiempo', 0.1)}
          <div>
            <label className="etiqueta">Hasta</label>
            <input
              className="campo py-2"
              type="datetime-local"
              value={aLocal(config.recargo_manual_hasta)}
              onChange={(e) => setConfig({ ...config, recargo_manual_hasta: aIso(e.target.value) })}
            />
          </div>
        </div>
        <Guardar
          estado={estados.manual ?? null}
          onClick={() =>
            guardarConfig('manual', {
              recargo_manual_nombre: config.recargo_manual_nombre,
              recargo_manual_multiplicador: config.recargo_manual_multiplicador,
              recargo_manual_factor_tiempo: config.recargo_manual_factor_tiempo,
              recargo_manual_hasta: config.recargo_manual_hasta,
            })
          }
        />
      </section>

      <section className="tarjeta p-5">
        <h2 className="font-serif text-xl font-bold">Rangos por distancia</h2>
        <p className="text-sm text-tinta">Distancia por calle desde la cocina. Por encima del último rango se suma el valor por km adicional.</p>
        <table className="mt-3 w-full text-sm">
          <thead className="text-left text-xs uppercase tracking-wider text-tinta">
            <tr>
              <th>Desde (km)</th>
              <th>Hasta (km)</th>
              <th>Tarifa (COP)</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rangos.map((r, i) => (
              <tr key={r.id ?? `n${i}`}>
                <td className="py-1 pr-2">
                  <input className="campo py-1.5" type="number" step={0.5} min={0} value={r.km_desde} onChange={(e) => setRangos(rangos.map((x, j) => (j === i ? { ...x, km_desde: Number(e.target.value) } : x)))} />
                </td>
                <td className="pr-2">
                  <input
                    className="campo py-1.5"
                    type="number"
                    step={0.5}
                    min={0}
                    placeholder="Sin límite"
                    value={r.km_hasta ?? ''}
                    onChange={(e) => setRangos(rangos.map((x, j) => (j === i ? { ...x, km_hasta: e.target.value === '' ? null : Number(e.target.value) } : x)))}
                  />
                </td>
                <td className="pr-2">
                  <input className="campo py-1.5" type="number" step={500} min={0} value={r.tarifa} onChange={(e) => setRangos(rangos.map((x, j) => (j === i ? { ...x, tarifa: Number(e.target.value) } : x)))} />
                </td>
                <td>
                  <button className="text-coral-oscuro underline" onClick={() => setRangos(rangos.filter((_, j) => j !== i))}>
                    Quitar
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <button
          className="mt-2 text-sm underline"
          onClick={() => {
            const ultimo = rangos[rangos.length - 1]
            const desde = ultimo ? Number(ultimo.km_hasta ?? ultimo.km_desde + 2) : 0
            setRangos([...rangos, { km_desde: desde, km_hasta: desde + 2, tarifa: (ultimo?.tarifa ?? 3000) + 2000 }])
          }}
        >
          Agregar rango
        </button>
        <Guardar estado={estados.rangos ?? null} onClick={guardarRangos} />
      </section>

      <section className="tarjeta p-5">
        <h2 className="font-serif text-xl font-bold">Franjas de hora pico</h2>
        <p className="text-sm text-tinta">
          Si varias franjas coinciden, se cobra la de multiplicador más alto. El factor de tiempo alarga el tiempo estimado porque el ruteo gratuito no
          conoce el tráfico.
        </p>
        <div className="mt-3 space-y-3">
          {franjas.map((f, i) => {
            const cambiar = (c: Partial<TarifaFranja>) => setFranjas(franjas.map((x, j) => (j === i ? { ...x, ...c } : x)))
            return (
              <div key={f.id ?? `n${i}`} className={`grid gap-3 rounded-xl border border-carbon/10 p-3 lg:grid-cols-[1.2fr_auto_auto_auto_90px_90px_auto] lg:items-end ${f.activa ? '' : 'opacity-60'}`}>
                <div>
                  <label className="etiqueta">Nombre</label>
                  <input className="campo py-1.5" value={f.nombre} onChange={(e) => cambiar({ nombre: e.target.value })} />
                </div>
                <div>
                  <label className="etiqueta">Días</label>
                  <div className="flex gap-1">
                    {DIAS.map((d, n) => (
                      <button
                        key={n}
                        type="button"
                        title={NOMBRES_DIAS[n]}
                        onClick={() => cambiar({ dias: f.dias.includes(n) ? f.dias.filter((x) => x !== n) : [...f.dias, n].sort() })}
                        className={`h-8 w-8 rounded-full text-xs ${f.dias.includes(n) ? 'bg-carbon text-crema' : 'border border-carbon/30'}`}
                      >
                        {d}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => cambiar({ incluye_festivos: !f.incluye_festivos })}
                      className={`h-8 rounded-full px-2 text-xs ${f.incluye_festivos ? 'bg-coral text-carbon' : 'border border-carbon/30'}`}
                    >
                      Festivos
                    </button>
                  </div>
                </div>
                <div>
                  <label className="etiqueta">Desde</label>
                  <input className="campo py-1.5" type="time" value={f.hora_inicio} onChange={(e) => cambiar({ hora_inicio: e.target.value })} />
                </div>
                <div>
                  <label className="etiqueta">Hasta</label>
                  <input className="campo py-1.5" type="time" value={f.hora_fin} onChange={(e) => cambiar({ hora_fin: e.target.value })} />
                </div>
                <div>
                  <label className="etiqueta">× Tarifa</label>
                  <input className="campo py-1.5" type="number" step={0.05} min={1} value={f.multiplicador} onChange={(e) => cambiar({ multiplicador: Number(e.target.value) })} />
                </div>
                <div>
                  <label className="etiqueta">× Tiempo</label>
                  <input className="campo py-1.5" type="number" step={0.1} min={1} value={f.factor_tiempo} onChange={(e) => cambiar({ factor_tiempo: Number(e.target.value) })} />
                </div>
                <div className="flex items-center gap-3 pb-2">
                  <label className="flex items-center gap-1 text-sm">
                    <input type="checkbox" className="accent-coral" checked={f.activa} onChange={(e) => cambiar({ activa: e.target.checked })} />
                    Activa
                  </label>
                  <button className="text-sm text-coral-oscuro underline" onClick={() => setFranjas(franjas.filter((_, j) => j !== i))}>
                    Quitar
                  </button>
                </div>
              </div>
            )
          })}
        </div>
        <button
          className="mt-2 text-sm underline"
          onClick={() => setFranjas([...franjas, { nombre: 'Nueva franja', dias: [1, 2, 3, 4, 5], incluye_festivos: false, hora_inicio: '18:00', hora_fin: '20:00', multiplicador: 1.2, factor_tiempo: 1.2, activa: true }])}
        >
          Agregar franja
        </button>
        <Guardar estado={estados.franjas ?? null} onClick={guardarFranjas} />
      </section>

      <section className="tarjeta p-5">
        <h2 className="font-serif text-xl font-bold">Simulador</h2>
        <p className="text-sm text-tinta">Toca el mapa y elige fecha y hora para ver cuánto se cobraría. Usa la línea recta × factor (la app real usa la ruta por calle).</p>
        <div className="mt-3 grid gap-4 lg:grid-cols-2">
          <MapaPin
            posicion={sim}
            centroInicial={{ lat: config.origen_lat, lng: config.origen_lng }}
            cobertura={coberturaParseada.valor}
            cocina={{ lat: config.origen_lat, lng: config.origen_lng }}
            onMover={(lat, lng) => setSim({ lat, lng })}
            alto="h-72"
          />
          <div className="space-y-3">
            <div>
              <label className="etiqueta">Fecha y hora</label>
              <input className="campo py-2" type="datetime-local" value={simFecha} onChange={(e) => setSimFecha(e.target.value)} />
            </div>
            {simulacion ? (
              <div className="rounded-xl bg-carbon p-4 text-sm text-crema">
                <p className={simulacion.dentro ? 'text-green-300' : 'text-coral'}>{simulacion.dentro ? 'Dentro de la zona' : 'Fuera de la zona (no se aceptaría)'}</p>
                <p>Distancia aprox.: {simulacion.km.toFixed(1)} km</p>
                <p>Tarifa del rango: {pesos(simulacion.tarifa_base)}</p>
                <p>
                  Franja: {simulacion.franja} × {simulacion.multiplicador}
                </p>
                <p className="mt-2 text-xl font-bold">Domicilio: {pesos(simulacion.domicilio)}</p>
                <p>Tiempo estimado: {simulacion.tiempo_estimado_min} min</p>
              </div>
            ) : (
              <p className="text-sm text-tinta">Toca un punto del mapa.</p>
            )}
          </div>
        </div>
      </section>

      <section className="tarjeta p-5">
        <h2 className="font-serif text-xl font-bold">Cocina y zona de cobertura</h2>
        <p className="text-sm text-tinta">
          Arrastra el punto para ubicar la cocina. Para cambiar la zona, dibújala en{' '}
          <a className="underline" href="https://geojson.io/#map=13/4.735/-74.04" target="_blank" rel="noreferrer">
            geojson.io
          </a>{' '}
          y pega aquí el GeoJSON.
        </p>
        <div className="mt-3 grid gap-4 lg:grid-cols-2">
          <MapaPin
            posicion={{ lat: config.origen_lat, lng: config.origen_lng }}
            centroInicial={{ lat: config.origen_lat, lng: config.origen_lng }}
            cobertura={coberturaParseada.valor}
            onMover={(lat, lng) => setConfig({ ...config, origen_lat: Number(lat.toFixed(6)), origen_lng: Number(lng.toFixed(6)) })}
            alto="h-80"
          />
          <div className="space-y-3">
            <div>
              <label className="etiqueta">Dirección de la cocina</label>
              <input className="campo py-2" value={config.origen_direccion} onChange={(e) => setConfig({ ...config, origen_direccion: e.target.value })} />
              <p className="mt-1 text-xs text-tinta">
                {config.origen_lat}, {config.origen_lng}
              </p>
            </div>
            <div>
              <label className="etiqueta">Zona (GeoJSON)</label>
              <textarea className="campo h-40 font-mono text-xs" value={coberturaTexto} onChange={(e) => setCoberturaTexto(e.target.value)} placeholder="Vacío = sin restricción de zona" />
              {coberturaParseada.error && <p className="text-sm text-coral-oscuro">{coberturaParseada.error}</p>}
            </div>
          </div>
        </div>
        <Guardar
          estado={estados.zona ?? null}
          onClick={() =>
            coberturaParseada.error
              ? avisar('zona', 'Corrige el GeoJSON antes de guardar.')
              : guardarConfig('zona', {
                  origen_lat: config.origen_lat,
                  origen_lng: config.origen_lng,
                  origen_direccion: config.origen_direccion,
                  cobertura: coberturaParseada.valor,
                })
          }
        />
      </section>

      <section className="tarjeta p-5">
        <h2 className="font-serif text-xl font-bold">Ajustes generales</h2>
        <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {campoNumero('Tarifa mínima (COP)', 'tarifa_minima', 500)}
          {campoNumero('Tope (COP)', 'tarifa_maxima', 500, '0 = sin tope')}
          {campoNumero('Redondear a (COP)', 'redondeo', 100)}
          {campoNumero('Valor km adicional', 'valor_km_adicional', 100)}
          {campoNumero('Minutos de preparación', 'minutos_preparacion', 1)}
          {campoNumero('Factor línea recta', 'factor_haversine', 0.05, 'Respaldo si falla el ruteo')}
          {campoNumero('Minutos por km (respaldo)', 'minutos_por_km', 0.5)}
          <div>
            <label className="etiqueta">WhatsApp del negocio</label>
            <input className="campo py-2" value={config.whatsapp_numero} onChange={(e) => setConfig({ ...config, whatsapp_numero: e.target.value })} />
            <p className="mt-1 text-xs text-tinta">Con indicativo: 57 + número</p>
          </div>
        </div>
        <Guardar
          estado={estados.general ?? null}
          onClick={() =>
            guardarConfig('general', {
              tarifa_minima: config.tarifa_minima,
              tarifa_maxima: config.tarifa_maxima,
              redondeo: config.redondeo,
              valor_km_adicional: config.valor_km_adicional,
              minutos_preparacion: config.minutos_preparacion,
              factor_haversine: config.factor_haversine,
              minutos_por_km: config.minutos_por_km,
              whatsapp_numero: config.whatsapp_numero.replace(/\D/g, ''),
            })
          }
        />
      </section>

      <section className="tarjeta p-5">
        <h2 className="font-serif text-xl font-bold">Festivos</h2>
        <p className="text-sm text-tinta">Las franjas marcadas con "Festivos" aplican estos días. Actualízalos cada año.</p>
        <ul className="mt-3 grid gap-1 text-sm sm:grid-cols-2 lg:grid-cols-3">
          {festivos.map((f) => (
            <li key={f.fecha} className="flex justify-between gap-2 rounded-lg px-2 py-1 hover:bg-papel">
              <span>
                {f.fecha} · {f.nombre}
              </span>
              <button
                className="text-coral-oscuro"
                aria-label={`Quitar ${f.fecha}`}
                onClick={async () => {
                  await supabase.from('festivos').delete().eq('fecha', f.fecha)
                  cargar()
                }}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
        <div className="mt-3 flex flex-wrap gap-2">
          <input className="campo w-auto py-2" type="date" value={nuevoFestivo.fecha} onChange={(e) => setNuevoFestivo({ ...nuevoFestivo, fecha: e.target.value })} />
          <input className="campo w-auto flex-1 py-2" placeholder="Nombre" value={nuevoFestivo.nombre} onChange={(e) => setNuevoFestivo({ ...nuevoFestivo, nombre: e.target.value })} />
          <button
            className="boton-borde py-2"
            disabled={!nuevoFestivo.fecha}
            onClick={async () => {
              await supabase.from('festivos').upsert(nuevoFestivo)
              setNuevoFestivo({ fecha: '', nombre: '' })
              cargar()
            }}
          >
            Agregar
          </button>
        </div>
      </section>
    </div>
  )
}
