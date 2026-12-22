import { useEffect, useRef, useState } from 'react'

/** A total that swaps only the digits that changed. At rest it is plain text, so it reads and copies as one number. */
export function Total({ value, className = '' }: { value: string; className?: string }) {
  const last = useRef(value)
  const [from, setFrom] = useState<string | null>(null)
  useEffect(() => {
    if (last.current === value) return
    setFrom(last.current); last.current = value
    const t = setTimeout(() => setFrom(null), 800)
    return () => clearTimeout(t)
  }, [value])
  if (from === null || from === value) return <strong className={className}>{value}</strong>
  let same = 0
  while (same < from.length && from[same] === value[same]) same++
  return (
    <strong className={className}><span className="t-digit-group is-animating" key={value}>{[...value].map((c, i) => {
      if (i < same || !/\d/.test(c)) return <span key={i} className="t-digit" data-same="">{c}</span>
      const old = from[from.length - (value.length - i)], end = value.length - i
      return <span key={i} className="t-digit-slot" data-old={old && /\d/.test(old) ? old : undefined} data-stagger={end === 3 ? 1 : end === 2 ? 2 : undefined}><span className="t-digit">{c}</span></span>
    })}</span></strong>
  )
}
