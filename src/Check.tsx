/** The burst: where each piece goes, in degrees, how far, its colour and its thickness. A dot is a line with no length. */
const BITS = [
  { to: -72, far: 53, color: '#e9b949', width: 5 }, { to: -38, far: 56, color: '#6b5a74', width: 4.5, dot: true }, { to: -8, far: 54, color: '#c98bc1', width: 5 }, { to: 32, far: 55, color: '#e9b949', width: 6, dot: true },
  { to: 74, far: 53, color: '#6b5a74', width: 4 }, { to: 122, far: 56, color: '#c98bc1', width: 6.5, dot: true }, { to: 162, far: 53, color: '#e9b949', width: 5 }, { to: 212, far: 55, color: '#6b5a74', width: 4.5, dot: true },
]
const at = (deg: number, r: number) => `${(60 + Math.cos((deg * Math.PI) / 180) * r).toFixed(2)} ${(60 + Math.sin((deg * Math.PI) / 180) * r).toFixed(2)}`

/** The one check mark of the product. The circle grows, the mark is drawn, and the full one also has a halo and a burst.
 *  Only radius and stroke move, never the scale: the browser draws the shape again in each frame, so it is sharp at any size. */
export function CheckMark({ size, label, full }: { size: number; label?: string; full?: boolean }) {
  return (
    <svg className={full ? 'ck full' : 'ck'} width={size} height={size} viewBox={full ? '0 0 120 120' : '31 31 58 58'} {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}>
      {full && <circle className="ck-halo" cx="60" cy="60" r="44" />}
      {full && BITS.map((b, i) => <path key={i} className={b.dot ? 'ck-bit dot' : 'ck-bit'} pathLength="1" d={`M${at(b.to, 12)}L${at(b.to, b.far)}`} stroke={b.color} strokeWidth={b.width} style={{ '--i': i % 4 } as React.CSSProperties} />)}
      <circle className="ck-disc" cx="60" cy="60" r="28" />
      <path className="ck-line" pathLength="1" d="M48.5 61 56.5 69 72 52.5" />
    </svg>
  )
}
