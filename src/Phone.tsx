import { useState } from 'react'
import { Button, Text } from '@mantine/core'
import { IconAntennaBars5, IconAntennaBarsOff, IconCloudCheck, IconCloudOff, IconPlayerStopFilled } from '@tabler/icons-react'
import { Conflict, Question } from './Question'
import { NoticeCard } from './Notice'
import { clock, dur, entries, openKeys, total, TIMER_START, type Action, type State } from './model'

export function Phone({ state, now, dispatch }: { state: State; now: number; dispatch: (a: Action) => void }) {
  const [ending, setEnding] = useState(false)
  const { online, view, pending } = state.phone
  const conflict = online ? state.conflict : null
  const list = entries(view, now, !!conflict).sort((a, b) => a.start - b.start)
  const running = !view.timer && !conflict
  const open = openKeys(view).filter((k) => k !== 'timer').length
  const at = Math.floor(now)
  const s = Math.floor((now - TIMER_START) * 60)
  return (
    <section className="phone" aria-label="Phone">
      <div className="ph-status"><span>{clock(now)}</span>{online ? <IconAntennaBars5 size={18} aria-label="Signal" /> : <IconAntennaBarsOff size={18} aria-label="No signal" />}</div>
      <div className="ph-scroll" tabIndex={0}>
        {!online && <p className="ph-offline"><IconCloudOff size={16} aria-hidden="true" />{pending ? 'You’re offline. Your change is saved here and will sync later.' : 'You’re offline. This may be out of date.'}</p>}
        {state.notice.phone && <NoticeCard key={state.notice.phone.kind} notice={state.notice.phone} device="phone" state={state}
          onUndo={() => dispatch({ type: 'undo', by: 'phone', at })} onRedo={() => dispatch({ type: 'redo', by: 'phone', at })} onDismiss={() => dispatch({ type: 'dismiss', device: 'phone' })} />}
        {conflict && <div className="ph-card"><Conflict conflict={conflict} device="phone" onChoose={(end) => dispatch({ type: 'choose', fix: { by: 'phone', at, end } })} /></div>}
        {running && (
          <div className="ph-card">
            {ending
              ? <Question k="timer" compact onCancel={() => setEnding(false)} onAnswer={(a) => { if (a.key === 'timer') dispatch({ type: 'fix', key: 'timer', fix: { by: 'phone', at, end: a.end } }); setEnding(false) }} />
              : <><Text size="sm" c="dimmed">Client call, since 16:30 yesterday</Text>
                <div className="ph-timer" role="timer">{Math.floor(s / 3600)}:{String(Math.floor(s / 60) % 60).padStart(2, '0')}:{String(s % 60).padStart(2, '0')}</div>
                <Button fullWidth variant="default" leftSection={<IconPlayerStopFilled size={16} />} onClick={() => setEnding(true)}>End timer</Button></>}
          </div>
        )}
        <div className="ph-day"><h2>Yesterday</h2><strong>{dur(total(list))}</strong></div>
        <ul className="ph-list">
          {list.map((e) => (
            <li key={e.id} className={e.disputed ? 'disputed' : ''}>
              <span><b>{e.label}</b><small>{e.running ? '16:30, still running' : e.disputed ? 'Not counted until you choose' : `${clock(e.start)} to ${clock(e.end)}`}</small></span>
              <span>{e.disputed ? '–' : dur(e.end - e.start)}</span>
            </li>
          ))}
        </ul>
        {view.gap?.kind === 'unsure' && <p className="ph-foot">14:30 to 16:30 is left out. You weren’t sure.</p>}
        {open > 0 && <p className="ph-foot">{open === 1 ? '1 more thing' : `${open} more things`} to check. It’s easier on your laptop.</p>}
        {online && !conflict && !running && open === 0 && <p className="ph-foot ok"><IconCloudCheck size={16} aria-hidden="true" />Same as your laptop</p>}
      </div>
    </section>
  )
}
