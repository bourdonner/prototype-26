import { IconAntennaBars5, IconAntennaBarsOff, IconBulb, IconCamera, IconClockFilled } from '@tabler/icons-react'
import { clock, dur, LONG_TIMER, TIMER_START, type Block } from './model'
import { REMINDER } from './Notice'

/** The phone before it is unlocked. The notification follows the record, so it never asks for something already done. */
export function Lock({ gone, left, running, first, ahead, showToday, online, reminder, onOpen }: { gone: boolean; left: number; running: boolean; first?: Block; ahead: number; showToday: boolean; online: boolean; reminder: boolean; onOpen: () => void }) {
  const cards = [
    ...(reminder ? [{ ...REMINDER, id: 'reminder' }] : []),
    ...(left ? [{ id: 'check', title: running ? `Timer running for over ${dur(LONG_TIMER)}` : 'Check yesterday', text: `${running ? `Started yesterday at ${clock(TIMER_START)}. ` : ''}${left === 1 ? '1 item' : `${left} items`} to check.` }]
      : showToday ? [{ id: 'today', title: `${dur(ahead)} planned today`, text: first ? `${clock(first.start)}, ${first.label}` : 'No tasks planned.' }] : []),
  ]
  return (
    <div className={gone ? 'lock gone' : 'lock'} inert={gone} aria-hidden={gone}>
      <div className="lock-status">{online ? <IconAntennaBars5 size={18} aria-label="Signal" /> : <IconAntennaBarsOff size={18} aria-label="No signal" />}</div>
      <p className="lock-date">Wednesday, December 23</p>
      <p className="lock-time">9:12</p>
      <div className="lock-stack">
        {cards.map((c) => (
          <button key={c.id} className="lock-card" onClick={onOpen}>
            <i><IconClockFilled size={24} /></i><span><b>{c.title}</b><span>{c.text}</span></span><small>now</small>
          </button>
        ))}
      </div>
      <div className="lock-foot" aria-hidden="true"><i><IconBulb size={22} /></i><i><IconCamera size={22} /></i></div>
      <button className="lock-bar" aria-label="Unlock" onClick={onOpen} />
    </div>
  )
}
