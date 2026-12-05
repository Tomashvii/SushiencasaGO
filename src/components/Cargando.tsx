export default function Cargando({ texto = 'Cargando…' }: { texto?: string }) {
  return (
    <div className="flex min-h-[40vh] items-center justify-center gap-3 text-carbon/70" role="status">
      <span className="h-5 w-5 animate-spin rounded-full border-2 border-coral border-t-transparent" />
      {texto}
    </div>
  )
}
