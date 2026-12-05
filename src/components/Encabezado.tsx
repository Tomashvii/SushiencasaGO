import type { ReactNode } from 'react'
import { Link } from 'react-router'
import Logo from './Logo'

/** Encabezado oscuro con las franjas coral de la carta 2026. */
export default function Encabezado({ izquierda, derecha, compacto = false }: { izquierda?: ReactNode; derecha?: ReactNode; compacto?: boolean }) {
  return (
    <header className="relative overflow-hidden bg-carbon text-crema">
      <div className="franjas pointer-events-none absolute inset-y-0 right-[-40px] w-48 opacity-90 [mask-image:linear-gradient(to_left,black,transparent)]" />
      <div className={`relative mx-auto flex max-w-5xl items-center gap-3 px-4 ${compacto ? 'py-2' : 'py-3'}`}>
        {izquierda}
        <Link to="/" className="shrink-0" aria-label="Ir al menú">
          <Logo className={compacto ? 'h-12 w-auto' : 'h-16 w-auto sm:h-20'} />
        </Link>
        <div className="ml-auto flex items-center gap-3">{derecha}</div>
      </div>
    </header>
  )
}
