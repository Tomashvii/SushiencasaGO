export default function Contador({
  valor,
  onCambio,
  min = 0,
  max = 50,
  etiqueta,
}: {
  valor: number
  onCambio: (v: number) => void
  min?: number
  max?: number
  etiqueta: string
}) {
  return (
    <div className="inline-flex items-center gap-2" role="group" aria-label={etiqueta}>
      <button
        type="button"
        className="grid h-8 w-8 place-items-center rounded-full border border-carbon/60 text-lg leading-none disabled:opacity-30"
        onClick={() => onCambio(Math.max(min, valor - 1))}
        disabled={valor <= min}
        aria-label={`Quitar uno: ${etiqueta}`}
      >
        −
      </button>
      <span className="w-5 text-center font-medium tabular-nums" aria-live="polite">
        {valor}
      </span>
      <button
        type="button"
        className="grid h-8 w-8 place-items-center rounded-full bg-coral text-lg leading-none text-carbon disabled:opacity-30"
        onClick={() => onCambio(Math.min(max, valor + 1))}
        disabled={valor >= max}
        aria-label={`Agregar uno: ${etiqueta}`}
      >
        +
      </button>
    </div>
  )
}
