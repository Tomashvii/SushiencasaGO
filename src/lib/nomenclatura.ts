// Lector de direcciones con nomenclatura colombiana (Bogotá).
// "Ak 7 #155c 20" → vía Carrera 7, cruce Calle 155C, placa 20 (a unos 20 m de la esquina).

export type TipoVia = 'Calle' | 'Carrera' | 'Diagonal' | 'Transversal'

export type DireccionColombiana = {
  via: { tipo: TipoVia; numero: string; avenida: boolean }
  cruce: { tipo: TipoVia; numero: string }
  placa: number | null
  sufijo: 'Sur' | 'Este' | null
  normalizada: string
}

const TIPOS: [RegExp, TipoVia, boolean][] = [
  [/^(avenida\s+calle|av\.?\s*calle|av\.?\s*cl|ac)$/, 'Calle', true],
  [/^(avenida\s+carrera|av\.?\s*carrera|av\.?\s*cra|av\.?\s*kr|ak)$/, 'Carrera', true],
  [/^(calle|cl|cll|clle|cale)$/, 'Calle', false],
  [/^(carrera|cra|cr|kr|kra|krr|carr|cra\.)$/, 'Carrera', false],
  [/^(diagonal|dg|diag)$/, 'Diagonal', false],
  [/^(transversal|tv|tr|trans|transv)$/, 'Transversal', false],
]

/** Calles y diagonales cruzan carreras y transversales, y viceversa. */
function tipoCruce(tipo: TipoVia): TipoVia {
  return tipo === 'Calle' || tipo === 'Diagonal' ? 'Carrera' : 'Calle'
}

function limpiar(texto: string): string {
  return texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/n[°ºo]\.?\s*/g, '# ')
    .replace(/\bno\.?\s+(?=\d)/g, '# ')
    .replace(/\bnumero\b/g, '#')
    .replace(/[,;]/g, ' ')
    .replace(/\./g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function formatoNumero(n: string): string {
  return n.replace(/\s+/g, '').replace(/bis/i, ' Bis').toUpperCase().replace(' BIS', ' Bis')
}

const PATRON =
  /^(?<tipo>avenida calle|avenida carrera|av ?calle|av ?carrera|av ?cra|av ?cl|av ?kr|[a-z]+)\s*(?<via>\d{1,3}\s?[a-z]?(?:\s?bis)?(?:\s?[a-z])?)\s*(?<sufijo1>sur|este)?\s*(?:#|-|\s)\s*(?<cruce>\d{1,3}\s?[a-z]?(?:\s?bis)?(?:\s?[a-z])?)\s*(?:-|\s)\s*(?<placa>\d{1,3})\b\s*(?<sufijo2>sur|este)?/

export function leerDireccion(texto: string): DireccionColombiana | null {
  const limpio = limpiar(texto)
  const m = PATRON.exec(limpio)
  if (!m?.groups) return null
  const tipoTexto = m.groups.tipo.replace(/\s+/g, ' ')
  const encontrado = TIPOS.find(([re]) => re.test(tipoTexto))
  if (!encontrado) return null
  const [, tipo, avenida] = encontrado
  const via = formatoNumero(m.groups.via)
  const cruce = formatoNumero(m.groups.cruce)
  const placa = m.groups.placa ? Number(m.groups.placa) : null
  const sufijoTexto = m.groups.sufijo1 || m.groups.sufijo2
  const sufijo = sufijoTexto === 'sur' ? 'Sur' : sufijoTexto === 'este' ? 'Este' : null
  const nombreVia = `${avenida ? 'Avenida ' : ''}${tipo} ${via}`
  return {
    via: { tipo, numero: via, avenida },
    cruce: { tipo: tipoCruce(tipo), numero: cruce },
    placa,
    sufijo,
    normalizada: `${nombreVia} # ${cruce}${placa !== null ? ` - ${placa}` : ''}${sufijo ? ` ${sufijo}` : ''}`,
  }
}

/** Expresión regular (para Overpass) que acepta cómo OSM suele nombrar la vía: "Carrera 7", "Avenida Carrera 7", "Calle 155C", "Calle 155 C". */
export function regexNombreOsm(tipo: TipoVia, numero: string): string {
  const [, base, resto] = /^(\d+)\s?(.*)$/.exec(numero) ?? [, numero, '']
  const letras = resto.replace(/\s+/g, '').replace(/bis/i, '')
  const esBis = /bis/i.test(resto)
  let sufijo = ''
  if (letras) sufijo += ` ?${letras.split('').join(' ?')}`
  if (esBis) sufijo += ' ?[Bb]is'
  return `^(Avenida |Av\\. )?${tipo} ${base}${sufijo}( (Sur|Este))?$`
}
