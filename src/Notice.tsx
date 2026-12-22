import { useState } from 'react'
import { Button, CloseButton, Group } from '@mantine/core'
import { IconArrowBackUp, IconBellRinging, IconCheck, IconDevices } from '@tabler/icons-react'
import { conflictKeys, describe, dur, openKeys, planned, type Day, type Device, type Key, type Notice, type State } from './model'

export const REMINDER = { title: 'Timer past its planned end', text: 'Client call was planned until 17:00 and is still running.' }

/** Today's messages stay out of Check yesterday, and the other way round. */
export const aboutToday = (n: Notice) => n.kind === 'plan' || n.kind === 'reminder'

export function Changes({ keys, day }: { keys: Key[]; day: Day }) {
  return <ul className="changes">{keys.map((k) => { const d = describe(k, day); return <li key={k}><s>{d.before}</s><b>{d.after}</b></li> })}</ul>
}

/** Says what another device changed. Stays until closed, and never reports what you did right here. */
export function NoticeCard({ notice: n, device, state, onUndo, onRedo, onDismiss }: { notice: Notice; device: Device; state: State; onUndo: () => void; onRedo: () => void; onDismiss: () => void }) {
  const [open, setOpen] = useState(device === 'laptop')
  const day = device === 'phone' ? state.phone.view : state.cloud
  const left = openKeys(day).length + conflictKeys(state.conflicts).length
  const keys = 'keys' in n ? n.keys.filter((k) => day[k]) : []
  let title = '', text = ''
  if (n.kind === 'updated') {
    title = 'Yesterday updated on another device'
    text = `${keys.length === 1 ? describe(keys[0], day).after : `${keys.length} changes`}.`
    if (left && device === 'phone' && !conflictKeys(state.conflicts).length) text += ` ${left} left to check.`
  } else if (n.kind === 'match') {
    title = 'Same change saved on two devices'
    text = n.matched.length === 1 ? `${describe(n.matched[0], day).after}. Duplicate removed.` : `${n.matched.length} duplicates removed.`
  } else if (n.kind === 'combined') {
    title = 'Changes from two devices merged'
    text = 'They affect different entries. Nothing was replaced.'
  } else if (n.kind === 'chosen') {
    title = 'Conflict resolved on another device'
    text = `${describe(n.key, day).after}.`
  } else if (n.kind === 'undone') {
    title = 'Changes undone on another device'
    text = 'Original record restored. The timer is running.'
  } else if (n.kind === 'redone') {
    title = 'Changes restored on another device'
    text = 'The previous answers are saved again.'
  } else if (n.kind === 'plan') {
    title = 'Today’s plan changed on another device'
    text = `${dur(planned(device === 'phone' ? state.phone.today : state.today))} planned today.`
  } else {
    ({ title, text } = REMINDER)
  }
  const Icon = n.kind === 'match' ? IconCheck : n.kind === 'undone' ? IconArrowBackUp : n.kind === 'reminder' ? IconBellRinging : IconDevices
  const canUndo = (n.kind === 'updated' || n.kind === 'redone') && !conflictKeys(state.conflicts).length
  const offline = device === 'phone' && !state.phone.online
  return (
    <section className={`notice ${n.kind}`} role="status">
      <Icon size={20} aria-hidden="true" />
      <div>
        <p className="n-title">{title}</p>
        <p>{text}</p>
        {open && keys.length > 0 && <Changes keys={keys} day={day} />}
        {n.kind === 'reminder'
          ? <><Group gap={8} mt={10}><Button size="xs" onClick={onDismiss}>End at 17:00</Button><Button size="xs" variant="default" onClick={onDismiss}>Keep running</Button></Group><p className="example">Example. The record does not change.</p></>
          : (keys.length > 0 && device === 'phone') || canUndo || (n.kind === 'undone' && state.undone)
            ? <Group gap={8} mt={10}>
                {keys.length > 0 && device === 'phone' && <Button size="xs" variant="default" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Hide changes' : 'See changes'}</Button>}
                {canUndo && !offline && <Button size="xs" variant="subtle" onClick={onUndo}>Undo</Button>}
                {n.kind === 'undone' && state.undone && !offline && <Button size="xs" variant="default" onClick={onRedo}>Restore changes</Button>}
              </Group> : null}
      </div>
      <CloseButton size="sm" aria-label="Close message" onClick={onDismiss} />
    </section>
  )
}
