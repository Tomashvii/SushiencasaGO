import { urlPublica } from '../lib/formato'
export default function Logo({ className = '' }: { className?: string }) {
  return <img src={urlPublica('/brand/logo.webp')} alt="Sushi en Casa" className={className} width={900} height={534} />
}
