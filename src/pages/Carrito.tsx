import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import Encabezado from '../components/Encabezado'
import Contador from '../components/Contador'
import MapaPin from '../components/MapaPin'
import { cargarConfig, cotizar, crearPedido } from '../lib/api'
import { itemsParaServidor, precioUnitario, useCarrito } from '../lib/carrito'
import { pesos } from '../lib/formato'
import { cajaDeCobertura, CAJA_NORTE_BOGOTA, ubicarDireccion } from '../lib/geocodificar'
import type { ConfigDomicilio, Cotizacion } from '../lib/tipos'

export default function Carrito() {
  const navegar = useNavigate()
  const { lineas, cliente, ubicacion, cupon, cambiarCantidad, quitar, setCliente, setUbicacion, setCupon, vaciar } = useCarrito()
  const [config, setConfig] = useState<ConfigDomicilio | null>(null)
  const [errorConfig, setErrorConfig] = useState(false)
  const [cotizacion, setCotizacion] = useState<Cotizacion | null>(null)
  const [cotizando, setCotizando] = useState(false)
  const [errorCotizacion, setErrorCotizacion] = useState<string | null>(null)
  const [buscando, setBuscando] = useState(false)
  const [avisoUbicacion, setAvisoUbicacion] = useState<string | null>(null)
  const [cuponEscrito, setCuponEscrito] = useState(cupon)
  const [enviando, setEnviando] = useState(false)
  const [errorEnvio, setErrorEnvio] = useState<string | null>(null)
  const busqueda = useRef<AbortController | null>(null)

  const subtotalLocal = lineas.reduce((t, l) => t + precioUnitario(l) * l.cantidad, 0)
  const items = useMemo(() => itemsParaServidor(lineas), [lineas])
  const caja = useMemo(() => (config ? cajaDeCobertura(config.cobertura) : null) ?? CAJA_NORTE_BOGOTA, [config])

  const cargarMapa = () => {
    setErrorConfig(false)
    cargarConfig()
      .then(setConfig)
      .catch(() => setErrorConfig(true))
  }
  useEffect(cargarMapa, [])

  // Recotiza cuando cambia el carrito, el pin o el cupón aplicado.
  // Una respuesta vieja que llegue tarde no pisa la más reciente.
  useEffect(() => {
    if (!lineas.length) return
    let vigente = true
    const t = setTimeout(() => {
      setCotizando(true)
      setErrorCotizacion(null)
      cotizar({ ...(ubicacion ?? {}), items, cupon: cupon || null })
        .then((c) => vigente && setCotizacion(c))
        .catch((e: Error) => {
          if (!vigente) return
          setCotizacion(null)
          setErrorCotizacion(e.message)
        })
        .finally(() => vigente && setCotizando(false))
    }, 400)
    return () => {
      vigente = false
      clearTimeout(t)
      setCotizando(false)
    }
  }, [items, ubicacion, cupon, lineas.length])

  const buscarEnMapa = async () => {
    busqueda.current?.abort()
    const control = new AbortController()
    busqueda.current = control
    setBuscando(true)
    setAvisoUbicacion(null)
    try {
      const r = await ubicarDireccion(cliente.direccion, caja, control.signal)
      if (r) {
        setUbicacion({ lat: r.lat, lng: r.lng })
        setAvisoUbicacion(
          r.precision === 'esquina'
            ? `Ubicamos la esquina de ${r.etiqueta}. Arrastra el pin hasta tu puerta si hace falta.`
            : 'Ubicación aproximada. Arrastra el pin hasta tu puerta.',
        )
      } else {
        setAvisoUbicacion('No encontramos esa dirección. Toca el mapa o arrastra el pin hasta tu puerta.')
        if (!ubicacion && config) setUbicacion({ lat: config.origen_lat, lng: config.origen_lng })
      }
    } catch {
      /* búsqueda cancelada */
    } finally {
      setBuscando(false)
    }
  }

  const usarMiUbicacion = () => {
    if (!navigator.geolocation) return setAvisoUbicacion('Tu navegador no permite compartir la ubicación.')
    setBuscando(true)
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setUbicacion({ lat: p.coords.latitude, lng: p.coords.longitude })
        setAvisoUbicacion('Usamos tu ubicación actual. Ajusta el pin si hace falta.')
        setBuscando(false)
      },
      () => {
        setAvisoUbicacion('No pudimos obtener tu ubicación. Escribe la dirección o toca el mapa.')
        setBuscando(false)
      },
      { enableHighAccuracy: true, timeout: 10000 },
    )
  }

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    if (!ubicacion) return setErrorEnvio('Marca tu dirección en el mapa para calcular el domicilio.')
    setEnviando(true)
    setErrorEnvio(null)
    try {
      const r = await crearPedido({
        cliente: {
          nombre: cliente.nombre,
          telefono: cliente.telefono,
          direccion: cliente.direccion,
          direccion_detalle: cliente.direccion_detalle,
          observaciones: cliente.observaciones,
        },
        lat: ubicacion.lat,
        lng: ubicacion.lng,
        items,
        cupon: cupon || null,
      })
      sessionStorage.setItem(`pedido-${r.numero}`, JSON.stringify({ ...r, total_mostrado: cotizacion?.total ?? null }))
      vaciar()
      navegar(`/pedido/${r.numero}`, { replace: true })
    } catch (err) {
      setErrorEnvio((err as Error).message)
    } finally {
      setEnviando(false)
    }
  }

  if (!lineas.length) {
    return (
      <div className="min-h-dvh">
        <Encabezado compacto />
        <div className="mx-auto max-w-lg px-4 py-16 text-center">
          <p className="font-serif text-2xl">Tu carrito está vacío</p>
          <Link to="/" className="boton-coral mt-6">
            Ver el menú
          </Link>
        </div>
      </div>
    )
  }

  const dom = cotizacion?.domicilio
  const fuera = cotizacion && ubicacion && !cotizacion.dentro_cobertura
  const cuponInvalido = !!(cotizacion?.cupon && !cotizacion.cupon.valido)
  const listo = !!(ubicacion && dom && !fuera && !cuponInvalido && cliente.nombre.trim() && cliente.telefono.trim() && cliente.direccion.trim())

  return (
    <div className="min-h-dvh pb-10">
      <Encabezado
        compacto
        izquierda={
          <Link to="/" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-coral text-xl text-carbon" aria-label="Volver al menú">
            ‹
          </Link>
        }
        derecha={<h1 className="font-serif text-xl tracking-[0.2em] uppercase">Tu pedido</h1>}
      />

      <form onSubmit={enviar} className="mx-auto max-w-lg space-y-6 px-4 pt-5">
        <section className="space-y-3">
          {lineas.map((l) => (
            <article key={l.clave} className="tarjeta flex gap-3 p-3">
              {l.foto_url && <img src={l.foto_url} alt="" className="h-20 w-20 rounded-xl object-cover" />}
              <div className="min-w-0 flex-1">
                <div className="flex justify-between gap-2">
                  <h2 className="font-serif text-lg font-bold leading-tight">{l.nombre}</h2>
                  <span className="font-semibold">{pesos(precioUnitario(l) * l.cantidad)}</span>
                </div>
                {l.adiciones.map((a) => (
                  <p key={a.adicion_id} className="text-xs font-light text-tinta">
                    + {a.cantidad > 1 ? `${a.cantidad}× ` : ''}
                    {a.nombre} · {a.precio === 0 ? 'incluida' : pesos(a.precio * a.cantidad)}
                  </p>
                ))}
                {l.nota && <p className="text-xs italic text-tinta">Nota: {l.nota}</p>}
                <div className="mt-2 flex items-center justify-between">
                  <Contador etiqueta={l.nombre} valor={l.cantidad} min={1} onCambio={(v) => cambiarCantidad(l.clave, v)} />
                  <button type="button" className="text-sm underline underline-offset-2" onClick={() => quitar(l.clave)}>
                    Quitar
                  </button>
                </div>
              </div>
            </article>
          ))}
          <Link to="/" className="block text-center text-sm underline underline-offset-4">
            Agregar más productos
          </Link>
        </section>

        <section className="space-y-4">
          <div>
            <label className="etiqueta" htmlFor="nombre">
              Nombre
            </label>
            <input id="nombre" className="campo" autoComplete="name" required maxLength={80} value={cliente.nombre} onChange={(e) => setCliente({ nombre: e.target.value })} />
          </div>
          <div>
            <label className="etiqueta" htmlFor="telefono">
              Teléfono (WhatsApp)
            </label>
            <input
              id="telefono"
              className="campo"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              required
              placeholder="300 123 4567"
              maxLength={20}
              value={cliente.telefono}
              onChange={(e) => setCliente({ telefono: e.target.value })}
            />
          </div>
          <div>
            <label className="etiqueta" htmlFor="direccion">
              Dirección de entrega
            </label>
            <div className="flex gap-2">
              <input
                id="direccion"
                className="campo"
                autoComplete="street-address"
                required
                maxLength={200}
                placeholder="Ej.: Ak 7 #155c 20"
                value={cliente.direccion}
                onChange={(e) => setCliente({ direccion: e.target.value })}
                onBlur={() => !ubicacion && cliente.direccion.trim().length > 5 && buscarEnMapa()}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    buscarEnMapa()
                  }
                }}
              />
              <button type="button" className="boton-borde shrink-0 px-4" onClick={buscarEnMapa} disabled={buscando || cliente.direccion.trim().length < 4}>
                Buscar
              </button>
            </div>
            <input
              className="campo mt-2"
              placeholder="Torre, apartamento, conjunto (opcional)"
              maxLength={120}
              value={cliente.direccion_detalle}
              onChange={(e) => setCliente({ direccion_detalle: e.target.value })}
              aria-label="Detalle de la dirección"
            />
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="etiqueta mb-0">Confirma tu ubicación</span>
              <button type="button" className="text-sm underline underline-offset-2" onClick={usarMiUbicacion} disabled={buscando}>
                Usar mi ubicación
              </button>
            </div>
            {errorConfig && (
              <div className="tarjeta p-4 text-center text-sm">
                No pudimos cargar el mapa.{' '}
                <button type="button" className="underline underline-offset-2" onClick={cargarMapa}>
                  Reintentar
                </button>
              </div>
            )}
            {config && (
              <MapaPin
                posicion={ubicacion}
                centroInicial={{ lat: config.origen_lat, lng: config.origen_lng }}
                cobertura={config.cobertura}
                onMover={(lat, lng) => {
                  setUbicacion({ lat, lng })
                  setAvisoUbicacion(null)
                }}
              />
            )}
            <p className="mt-2 text-xs font-light text-tinta" aria-live="polite">
              {buscando ? 'Buscando…' : avisoUbicacion ?? (ubicacion ? 'Arrastra el pin si no está en tu puerta.' : 'Busca tu dirección o toca el mapa para poner el pin.')}
            </p>
          </div>

          <div>
            <label className="etiqueta" htmlFor="obs">
              Observaciones
            </label>
            <textarea
              id="obs"
              className="campo min-h-20"
              maxLength={500}
              placeholder="Ej.: dejar en portería"
              value={cliente.observaciones}
              onChange={(e) => setCliente({ observaciones: e.target.value })}
            />
          </div>

          <div>
            <label className="etiqueta" htmlFor="cupon">
              Cupón
            </label>
            <div className="flex gap-2">
              <input
                id="cupon"
                className="campo uppercase"
                placeholder="Código"
                maxLength={30}
                value={cuponEscrito}
                onChange={(e) => setCuponEscrito(e.target.value.toUpperCase())}
              />
              {cupon ? (
                <button
                  type="button"
                  className="boton-borde shrink-0 px-4"
                  onClick={() => {
                    setCupon('')
                    setCuponEscrito('')
                  }}
                >
                  Quitar
                </button>
              ) : (
                <button type="button" className="boton-borde shrink-0 px-4" onClick={() => setCupon(cuponEscrito.trim())} disabled={!cuponEscrito.trim()}>
                  Aplicar
                </button>
              )}
            </div>
            {cotizacion?.cupon && (
              <p className={`mt-1 text-sm ${cotizacion.cupon.valido ? 'text-green-800' : 'text-coral-oscuro'}`}>
                {cotizacion.cupon.valido ? `Cupón ${cotizacion.cupon.codigo} aplicado` : cotizacion.cupon.motivo}
              </p>
            )}
          </div>
        </section>

        {ubicacion && (
          <section className="rounded-2xl bg-carbon p-4 text-crema" aria-live="polite">
            {cotizando && !cotizacion ? (
              <p className="text-sm">Calculando domicilio…</p>
            ) : fuera ? (
              <>
                <p className="text-sm font-semibold uppercase tracking-[0.15em] text-coral">Fuera de la zona de cobertura</p>
                <p className="mt-1 text-sm font-light">
                  Por ahora entregamos en el norte de Bogotá. Revisa el pin o escríbenos por WhatsApp para ver si podemos llegar.
                </p>
              </>
            ) : dom ? (
              <>
                <p className="text-sm font-semibold uppercase tracking-[0.15em] text-coral">Dentro de la zona de cobertura</p>
                <p className="mt-1 text-sm font-light">
                  Distancia por ruta: {dom.km.toLocaleString('es-CO', { maximumFractionDigits: 1 })} km
                  {dom.fuente === 'haversine' && ' (aprox.)'}
                </p>
                <p className="text-sm font-light">Tiempo estimado: {dom.tiempo_estimado_min} minutos</p>
                {dom.multiplicador > 1 && (
                  <p className="mt-2 inline-block rounded-full bg-coral px-3 py-0.5 text-xs font-medium text-carbon">Tarifa de hora pico · {dom.franja}</p>
                )}
              </>
            ) : errorCotizacion ? (
              <p className="text-sm">{errorCotizacion}</p>
            ) : null}
          </section>
        )}

        <section className="space-y-1 text-[15px]">
          <div className="flex justify-between">
            <span>Subtotal</span>
            <span>{pesos(cotizacion?.subtotal || subtotalLocal)}</span>
          </div>
          {!!cotizacion?.descuento && (
            <div className="flex justify-between text-green-800">
              <span>Descuento</span>
              <span>−{pesos(cotizacion.descuento)}</span>
            </div>
          )}
          <div className="flex justify-between">
            <span>Domicilio</span>
            <span>{dom && !fuera ? pesos(dom.domicilio) : '—'}</span>
          </div>
          <div className="mt-2 flex justify-between border-t-2 border-carbon pt-2 text-xl font-bold">
            <span>Total</span>
            <span>{pesos(cotizacion && dom && !fuera ? cotizacion.total : subtotalLocal - (cotizacion?.descuento ?? 0))}</span>
          </div>
        </section>

        {cuponInvalido && <p className="text-center text-sm text-coral-oscuro">Quita el cupón o usa uno válido para continuar.</p>}
        {errorEnvio && <p className="rounded-xl bg-coral/15 p-3 text-sm text-coral-oscuro">{errorEnvio}</p>}

        <button type="submit" className="boton-coral w-full py-4 text-base" disabled={!listo || enviando || cotizando}>
          {enviando ? 'Enviando pedido…' : 'Finalizar pedido por WhatsApp'}
        </button>
        <p className="text-center text-xs font-light text-tinta">
          Al finalizar se abre WhatsApp con tu pedido ya escrito. El pago se coordina por WhatsApp.
        </p>
      </form>
    </div>
  )
}
