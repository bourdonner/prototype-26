import { IconDeviceLaptop, IconDeviceMobile, IconPencil } from '@tabler/icons-react'
import { clock, dur, PLAN, type Entry } from './model'

/** Everything that is not being asked about steps back, but stays readable. */
const START = 12 * 60 + 45
const PX = 2.1

export function Timeline({ entries, preview, disputedText, focus, active }: { active: string[] | null; entries: Entry[]; preview: string[]; disputedText?: Record<string, string>; focus?: { from: number; to: number; text: string } | null }) {
  const last = Math.max(17 * 60 + 45, ...entries.filter((e) => !e.running).map((e) => e.end + 20))
  const y = (min: number) => (min - START) * PX
  const hours = Array.from({ length: Math.floor(last / 60) - 12 }, (_, i) => (13 + i) * 60)
  const [a, b] = [entries.find((e) => e.id === 'a')!, entries.find((e) => e.id === 'b')!]
  const tone = (id: string) => (!active ? '' : active.includes(id) ? ' now' : ' away')
  const lanes = a.end > b.start
  return (
    <div className="tl">
      <div className="tl-head" aria-hidden="true"><span /><span>Planned</span><span>Recorded</span></div>
      <div className="tl-body" style={{ height: y(last) }}>
        <div className="tl-hours" aria-hidden="true">{hours.map((t) => <span key={t} style={{ top: y(t) }}>{clock(t)}</span>)}</div>
        <ul className="tl-col" aria-label="Planned">
          {PLAN.map((p) => (
            <li key={p.id} className={`block plan${tone(p.id)}`} style={{ top: y(p.start) + 1, height: (p.end - p.start) * PX - 2 }}>
              <strong>{p.label}</strong><span>{clock(p.start)} to {clock(p.end)}</span>
            </li>
          ))}
        </ul>
        <ul className="tl-col" aria-label="Recorded">
          {focus && <li className={`hole${focus.text === 'Nothing recorded' ? '' : ' answered'}${tone('gap')}`} style={{ top: y(focus.from) + 1, height: (focus.to - focus.from) * PX - 2 }}>{focus.text}</li>}
          {entries.map((e) => {
            const end = e.running ? last : e.end
            const lane = lanes && (e.id === 'a' || e.id === 'b') ? e.id : ''
            const Icon = e.source === 'phone' ? IconDeviceMobile : e.source === 'added' ? IconPencil : IconDeviceLaptop
            const where = e.source === 'phone' ? 'Tracked on phone' : e.source === 'added' ? 'Added this morning' : 'Tracked on laptop'
            const height = (end - e.start) * PX - 2
            return (
              <li key={e.id} className={['block', 'rec', lane && `lane-${lane}`, e.running && 'running', e.disputed && 'disputed', preview.includes(e.id) && 'preview', height < 44 && 'short'].filter(Boolean).join(' ') + tone(e.id)} style={{ top: y(e.start) + 1, height }}>
                <strong>{e.label}</strong>
                <span>{e.running ? `16:30, still running` : e.disputed ? disputedText?.[e.id] : `${clock(e.start)} to ${clock(e.end)}`}{!e.disputed && !lane && <> · {dur(e.end - e.start)}</>}</span>
                {height > 62 && !lane && <span className="src"><Icon size={14} aria-hidden="true" />{where}</span>}
              </li>
            )
          })}
          {lanes && <li className={`twice${tone('a')}`} style={{ top: y(b.start), height: (a.end - b.start) * PX }}><span>{dur(a.end - b.start)} counted twice</span></li>}
        </ul>
      </div>
    </div>
  )
}
