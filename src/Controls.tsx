import { Menu, SegmentedControl, Switch } from '@mantine/core'
import { IconAlertTriangle, IconBell, IconCalendarOff, IconCheck, IconChevronDown, IconChevronLeft, IconChevronRight, IconCircleCheck, IconClockFilled, IconClockPlay, IconDeviceLaptop, IconDeviceMobile, IconDevices, IconGitMerge, IconRefresh, IconStack2, IconSun } from '@tabler/icons-react'
import type { Scenario } from './model'

export type View = 'both' | 'laptop' | 'phone'
export type Situation = Scenario | 'pile'
type Item = { value: Situation; /** Its full name, on its own */ label: string; title: string; hint: string; icon: typeof IconBell; tone?: 'conflict' }

const merged = (value: Situation, subject: string): Item => ({ value, label: `${subject}, same answer: merged`, title: 'Same answer', hint: 'Merged', icon: IconGitMerge })
const conflict = (value: Situation, subject: string): Item => ({ value, label: `${subject}, different answers: conflict`, title: 'Different answers', hint: 'Conflict', icon: IconAlertTriangle, tone: 'conflict' })
/** Each subject has its plain case, and what happens when two devices answered it apart. */
const GROUPS: { name: string; icon: typeof IconBell; items: Item[] }[] = [
  { name: 'Whole day', icon: IconSun, items: [{ value: 'online', label: '3 alerts', title: '3 alerts', hint: 'Main flow', icon: IconBell }, { value: 'clean', label: 'No problems yesterday', title: 'No alerts', hint: 'Only today is offered', icon: IconCircleCheck }, merged('all-merged', '3 alerts'), conflict('all-conflict', '3 alerts')] },
  { name: 'Overlapping entries', icon: IconStack2, items: [{ value: 'pile', label: 'Overlap, 3 and 4 entries at once', title: '3 and 4 entries', hint: 'At the same time', icon: IconBell }, merged('overlap-merged', 'Overlap'), conflict('overlap-conflict', 'Overlap')] },
  { name: 'Empty time', icon: IconCalendarOff, items: [merged('gap-merged', 'Empty time'), conflict('gap-conflict', 'Empty time')] },
  { name: 'Timer', icon: IconClockPlay, items: [{ value: 'over', label: 'Timer past its planned end', title: 'Past its planned end', hint: 'Notification', icon: IconBell }, merged('timer-merged', 'Timer'), conflict('timer-conflict', 'Timer')] },
]
const ALL = GROUPS.flatMap((g) => g.items.map((i) => ({ ...i, group: g })))

type Props = { kind: Situation; onStart: (k: Situation) => void; /** From the beginning, waiting for Start prototype */ onAgain: () => void; view: View; onView: (v: View) => void; narrow: boolean; signal: boolean; onSignal?: (v: boolean) => void; notes: React.ReactNode }

/** The controls of the prototype, outside the product. */
export function Controls({ kind, onStart, onAgain, view, onView, narrow, signal, onSignal, notes }: Props) {
  const at = ALL.findIndex((i) => i.value === kind), now = ALL[at], Icon = now.group.icon
  const step = (d: number) => onStart(ALL[(at + d + ALL.length) % ALL.length].value)
  const tab = (value: View, label: string, I: typeof IconBell) => ({ value, label: <span className="tab"><I size={17} aria-hidden="true" /><span>{label}</span></span> })
  return (
    <header className="demo" aria-label="Prototype controls">
      <div className="brand"><i aria-hidden="true"><IconClockFilled size={20} /></i><h1>Check yesterday<small>Prototype</small></h1></div>
      <div className="pick">
        <button className="step-to" aria-label="Previous situation" onClick={() => step(-1)}><IconChevronLeft size={18} /></button>
        <Menu withInitialFocusPlaceholder={false} position="bottom" offset={16} radius={20} shadow="xl" width="min(980px, calc(100vw - 24px))" transitionProps={{ transition: 'pop', duration: 200 }}>
          <Menu.Target><button className="pick-now"><i aria-hidden="true"><Icon size={18} /></i><span className="sr">Situation: </span><span><small>{now.group.name}</small><b>{now.title}</b></span><IconChevronDown size={16} aria-hidden="true" /></button></Menu.Target>
          <Menu.Dropdown className="mega" aria-label="Situations">
            {GROUPS.map((g) => <div key={g.name} className="mega-col" role="group" aria-label={g.name}><p aria-hidden="true"><g.icon size={17} />{g.name}</p>
              {g.items.map((i) => <Menu.Item key={i.value} aria-current={i.value === kind || undefined} className={i.tone} leftSection={<i.icon size={18} />} rightSection={i.value === kind && <IconCheck size={16} />} onClick={() => onStart(i.value)}><span className="sr">{i.label}. </span><b>{i.title}</b><small>{i.hint}</small></Menu.Item>)}
            </div>)}
          </Menu.Dropdown>
        </Menu>
        <button className="step-to" aria-label="Next situation" onClick={() => step(1)}><IconChevronRight size={18} /></button>
      </div>
      <SegmentedControl className="tabs" radius="xl" aria-label="Screens" value={view} onChange={(v) => onView(v as View)} data={[...(narrow ? [] : [tab('both', 'Both', IconDevices)]), tab('laptop', 'Laptop', IconDeviceLaptop), tab('phone', 'Phone', IconDeviceMobile)]} />
      <div className="demo-end">
        <Switch size="sm" label="Phone has signal" disabled={!onSignal} checked={signal} onChange={(e) => onSignal?.(e.currentTarget.checked)} />
        {notes}
        <button className="ctl" onClick={onAgain}><IconRefresh size={18} aria-hidden="true" />Start over</button>
      </div>
    </header>
  )
}
