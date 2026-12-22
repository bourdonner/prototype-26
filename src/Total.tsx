/** A number that rolls to its next value, up or down, like the time wheel. Each digit is one real character, and the strip that moves
 *  is drawn with ::before, so the total always reads and copies as plain text. Digits keep their place from the right: tens stay tens. */
export function Total({ value, className = '', tag: Tag = 'strong' }: { value: string; className?: string; tag?: 'strong' | 'span' }) {
  return (
    <Tag className={className}>{value.split(/(\d[\d,]*)/).map((part, n) => (!/^\d/.test(part) ? part : [...part].map((c, i) => {
      const key = `${n}-${part.length - i}`
      return /\d/.test(c) ? <span key={key} className="digit" style={{ '--d': c } as React.CSSProperties}>{c}</span> : <span key={key}>{c}</span>
    })))}</Tag>
  )
}
