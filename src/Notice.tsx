import { useEffect, useState } from 'react'
import { Button, CloseButton, Group } from '@mantine/core'
import { IconArrowBackUp, IconArrowRight, IconChevronDown, IconClockFilled, IconDevices } from '@tabler/icons-react'
import { CheckMark } from './Check'
import { change, conflictKeys, describe, dur, openKeys, planned, type Day, type Device, type Key, type Notice, type State } from './model'

/** Today's messages stay out of Check yesterday, and the other way round. */
export const aboutToday = (n: Notice) => n.kind === 'plan'

export function Changes({ keys, day }: { keys: Key[]; day: Day }) {
  return <ul className="changes">{keys.map((k) => { const d = change(k, day); return <li key={k}><p>{d.name}</p><div><span><span className="sr">Before: </span>{d.before}</span><IconArrowRight size={16} aria-hidden="true" /><b><span className="sr">After: </span>{d.after}</b></div></li> })}</ul>
}

/** Says what another device changed, and never reports what was done right here. On the laptop it stays in the corner until closed.
 *  On the phone it is a system notification: it leaves by itself, and a tap opens it with its actions. */
export function NoticeCard({ notice: n, device, state, onUndo, onRedo, onDismiss }: { notice: Notice; device: Device; state: State; onUndo: () => void; onRedo: () => void; onDismiss: () => void }) {
  // Merged answers need nothing from the person, so the summary waits for a click on both screens.
  const merged = n.kind === 'match', ios = device === 'phone', folds = ios || merged
  const [open, setOpen] = useState(!folds)
  useEffect(() => { if (!ios || open || n.kind === 'undone') return; const t = setTimeout(onDismiss, 8000); return () => clearTimeout(t) }, [open])
  const day = device === 'phone' ? state.phone.view : state.cloud
  const left = openKeys(day).length + conflictKeys(state.conflicts).length
  const keys = (n.kind === 'match' ? [...new Set([...n.matched, ...n.keys])] : 'keys' in n ? n.keys : []).filter((k) => day[k])
  let title = '', text = ''
  if (n.kind === 'updated') {
    title = 'Yesterday updated on another device'
    text = `${keys.length === 1 ? describe(keys[0], day).after : `${keys.length} changes`}.`
    if (left && device === 'phone' && !conflictKeys(state.conflicts).length) text += ` ${left} left to check.`
  } else if (n.kind === 'match') {
    title = `${keys.length} ${keys.length === 1 ? 'change' : 'changes'} merged`
    text = open ? 'Hide changes' : 'View changes'
  } else if (n.kind === 'combined') {
    title = 'Changes to different entries merged'
    text = 'Nothing was replaced.'
  } else if (n.kind === 'chosen') {
    title = 'Conflict resolved on another device'
    text = `${describe(n.key, day).after}.`
  } else if (n.kind === 'undone') {
    title = 'Changes undone on another device'
    text = 'Original record restored. The timer is running.'
  } else if (n.kind === 'redone') {
    title = 'Changes restored on another device'
    text = 'Previous answers saved again.'
  } else {
    title = 'Today’s plan changed on another device'
    text = `${dur(planned(device === 'phone' ? state.phone.today : state.today))} planned.`
  }
  const Icon = n.kind === 'undone' ? IconArrowBackUp : IconDevices
  const canUndo = (n.kind === 'updated' || n.kind === 'redone') && !conflictKeys(state.conflicts).length
  const offline = device === 'phone' && !state.phone.online
  const words = <><p className="n-title">{title}</p><p>{text}{merged && <IconChevronDown className="n-chev" size={16} aria-hidden="true" />}</p></>
  return (
    <section className={`notice ${n.kind}${ios ? ' ios' : ''}${merged ? ' folds' : ''}`} role="status">
      {ios ? <i className="n-app" aria-hidden="true"><IconClockFilled size={22} /></i> : n.kind === 'match' ? <CheckMark size={22} /> : <Icon size={20} aria-hidden="true" />}
      <div>
        {folds ? <button className="n-main" aria-expanded={open} onClick={() => setOpen(!open)}>{words}</button> : words}
      </div>
      <CloseButton size="sm" aria-label="Close message" onClick={onDismiss} />
      <div className="n-more">
        {open && keys.length > 0 && <Changes keys={keys} day={day} />}
        {open && !offline && canUndo || (n.kind === 'undone' && state.undone && !offline)
            ? <Group gap={8} mt={10}>
                {canUndo && <Button size="xs" variant={ios ? 'default' : 'subtle'} onClick={onUndo}>Undo</Button>}
                {n.kind === 'undone' && state.undone && <Button size="xs" variant="default" onClick={onRedo}>Restore changes</Button>}
              </Group> : null}
      </div>
    </section>
  )
}
