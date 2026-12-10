import { useEffect, useId, useRef, useState } from 'react'
import { buscarEsquina, type Caja, type ResultadoUbicacion, type Sugerencia, sugerirDirecciones } from '../lib/geocodificar'
import { leerDireccion } from '../lib/nomenclatura'

/** Pausa al escribir antes de buscar (ms). */
export const PAUSA_BUSQUEDA = 700

type Props = {
  valor: string
  caja: Caja
  onCambio: (texto: string) => void
  /** Se llama con la ubicación encontrada; null si no se encontró nada. */
  onUbicar: (r: ResultadoUbicacion | null) => void
  onBuscando: (buscando: boolean) => void
}

/**
 * Campo de dirección con autocompletado.
 * Al dejar de escribir: si es una dirección colombiana (Cl 147 # 19-20) busca la esquina y mueve el pin;
 * si no, mueve el pin a la mejor sugerencia. La lista deja elegir otra sugerencia.
 */
export default function CampoDireccion({ valor, caja, onCambio, onUbicar, onBuscando }: Props) {
  const idLista = useId()
  const [sugerencias, setSugerencias] = useState<Sugerencia[]>([])
  const [listaAbierta, setListaAbierta] = useState(false)
  const [activa, setActiva] = useState(-1)
  // Solo se busca cuando el cliente escribe, no cuando el texto viene guardado del carrito.
  const [escrito, setEscrito] = useState<string | null>(null)
  const control = useRef<AbortController | null>(null)
  const ultimoUbicado = useRef<string>('')

  // Callbacks en refs para no relanzar la búsqueda cuando el padre se vuelve a pintar.
  const cb = useRef({ onUbicar, onBuscando })
  cb.current = { onUbicar, onBuscando }

  const ubicar = async (texto: string, forzar = false) => {
    const limpio = texto.trim()
    if (limpio.length < 5) return
    if (!forzar && limpio === ultimoUbicado.current) return
    control.current?.abort()
    const c = new AbortController()
    control.current = c
    cb.current.onBuscando(true)
    try {
      const dir = leerDireccion(limpio)
      const [lista, esquina] = await Promise.all([
        sugerirDirecciones(limpio, caja, c.signal).catch((e) => {
          if ((e as Error).name === 'AbortError') throw e
          return [] as Sugerencia[]
        }),
        dir
          ? buscarEsquina(limpio, caja, c.signal).catch((e) => {
              if ((e as Error).name === 'AbortError') throw e
              return null
            })
          : Promise.resolve(null),
      ])
      if (c.signal.aborted) return
      ultimoUbicado.current = limpio
      setSugerencias(lista)
      setActiva(-1)
      if (esquina) cb.current.onUbicar(esquina)
      // Con nomenclatura, la sugerencia de texto suele ser la calle entera (lejos de la casa): mejor no mover el pin.
      else if (!dir && lista[0]) cb.current.onUbicar({ lat: lista[0].lat, lng: lista[0].lng, precision: 'aproximada', etiqueta: lista[0].titulo })
      else cb.current.onUbicar(null)
    } catch {
      /* búsqueda cancelada por una más nueva */
    } finally {
      if (control.current === c) cb.current.onBuscando(false)
    }
  }

  useEffect(() => {
    if (escrito === null) return
    const t = setTimeout(() => ubicar(escrito), PAUSA_BUSQUEDA)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [escrito])

  useEffect(() => () => control.current?.abort(), [])

  const elegir = (s: Sugerencia) => {
    control.current?.abort()
    cb.current.onBuscando(false)
    // Si escribió una dirección con nomenclatura se conserva; si buscó un lugar, se completa con la sugerencia.
    const texto = leerDireccion(valor) ? valor : [s.titulo, s.detalle].filter(Boolean).join(', ').slice(0, 200)
    ultimoUbicado.current = texto.trim()
    onCambio(texto)
    setListaAbierta(false)
    setActiva(-1)
    cb.current.onUbicar({ lat: s.lat, lng: s.lng, precision: 'aproximada', etiqueta: s.titulo })
  }

  const mostrarLista = listaAbierta && sugerencias.length > 0

  return (
    <div className="relative">
      <div className="flex gap-2">
        <input
          id="direccion"
          className="campo"
          autoComplete="street-address"
          required
          maxLength={200}
          placeholder="Ej.: Calle 147 # 19-20 o el nombre de tu conjunto"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={mostrarLista}
          aria-controls={idLista}
          aria-activedescendant={mostrarLista && activa >= 0 ? `${idLista}-${activa}` : undefined}
          value={valor}
          onChange={(e) => {
            onCambio(e.target.value)
            setEscrito(e.target.value)
            setListaAbierta(true)
          }}
          onFocus={() => setListaAbierta(true)}
          onBlur={() => setTimeout(() => setListaAbierta(false), 150)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown' && sugerencias.length) {
              e.preventDefault()
              setListaAbierta(true)
              setActiva((i) => (i + 1) % sugerencias.length)
            } else if (e.key === 'ArrowUp' && sugerencias.length) {
              e.preventDefault()
              setActiva((i) => (i <= 0 ? sugerencias.length - 1 : i - 1))
            } else if (e.key === 'Escape') {
              setListaAbierta(false)
            } else if (e.key === 'Enter') {
              e.preventDefault()
              if (mostrarLista && activa >= 0) elegir(sugerencias[activa])
              else {
                setListaAbierta(false)
                ubicar(valor, true)
              }
            }
          }}
        />
        <button type="button" className="boton-borde shrink-0 px-4" onClick={() => ubicar(valor, true)} disabled={valor.trim().length < 5}>
          Buscar
        </button>
      </div>
      {mostrarLista && (
        <ul
          id={idLista}
          role="listbox"
          aria-label="Sugerencias de dirección"
          className="absolute inset-x-0 top-full z-[1100] mt-1 max-h-72 overflow-auto rounded-xl bg-marfil py-1 shadow-xl ring-1 ring-carbon/15"
        >
          {sugerencias.map((s, i) => (
            <li
              key={s.id}
              id={`${idLista}-${i}`}
              role="option"
              aria-selected={i === activa}
              className={`flex cursor-pointer items-start gap-2 px-3 py-2 ${i === activa ? 'bg-coral/15' : 'hover:bg-papel'}`}
              // mousedown para que el blur del campo no cierre la lista antes del clic
              onMouseDown={(e) => {
                e.preventDefault()
                elegir(s)
              }}
            >
              <span aria-hidden className="pt-0.5 text-coral">
                📍
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{s.titulo}</span>
                {s.detalle && <span className="block truncate text-xs font-light text-tinta">{s.detalle}</span>}
              </span>
            </li>
          ))}
          <li className="px-3 pb-1 pt-2 text-[11px] font-light text-tinta" aria-hidden>
            Elige una opción o sigue escribiendo; luego ajusta el pin en el mapa.
          </li>
        </ul>
      )}
    </div>
  )
}
