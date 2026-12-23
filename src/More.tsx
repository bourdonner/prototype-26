import { useEffect, useRef, useState } from 'react'
import { IconArrowUpRight, IconChevronDown, IconClockPlay, IconGitMerge, IconStack2 } from '@tabler/icons-react'
import type { Situation } from './Controls'

/** What the main flow does not reach by itself. */
const FEATURES: { at: Situation; icon: typeof IconStack2; title: string; text: string }[] = [
  { at: 'over', icon: IconClockPlay, title: 'Live Activity', text: 'Twenty minutes after the planned end, the lock screen and the laptop ask if the work continues.' },
  { at: 'pile', icon: IconStack2, title: '3 and 4 entries at once', text: 'More than two entries at the same time are sorted on the timeline.' },
  { at: 'all-merged', icon: IconGitMerge, title: 'Matching answers merged', text: 'Identical answers from two devices are counted once.' },
]

/** Under the screens, outside the product: goes straight to the other features. */
export function More({ kind, onOpen }: { kind: Situation; onOpen: (k: Situation) => void }) {
  const [open, setOpen] = useState(false), box = useRef<HTMLElement>(null)
  const smooth = (): ScrollBehavior => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth')
  useEffect(() => { if (open) box.current?.scrollIntoView({ block: 'end', behavior: smooth() }) }, [open])
  return (
    <section className="more" aria-label="Other features" ref={box}>
      <button className="more-open" aria-expanded={open} onClick={() => setOpen(!open)}>Let’s see what other features Erick made<IconChevronDown size={18} aria-hidden="true" /></button>
      {open && <ul>{FEATURES.map((f) => <li key={f.at}><button aria-current={f.at === kind || undefined} onClick={() => { onOpen(f.at); scrollTo({ top: 0, behavior: smooth() }) }}>
        <i aria-hidden="true"><f.icon size={22} /></i><b>{f.title}</b><span>{f.text}</span><IconArrowUpRight className="more-go" size={18} aria-hidden="true" /></button></li>)}</ul>}
    </section>
  )
}
