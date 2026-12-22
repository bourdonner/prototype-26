import { useState } from 'react'
import { Button, CloseButton, Group } from '@mantine/core'
import { IconArrowBackUp, IconBellRinging, IconCheck, IconDeviceLaptop, IconDeviceMobile } from '@tabler/icons-react'
import { conflictKeys, describe, openKeys, type Day, type Device, type Key, type Notice, type State } from './model'

export function Changes({ keys, day }: { keys: Key[]; day: Day }) {
  return <ul className="changes">{keys.map((k) => { const d = describe(k, day); return <li key={k}><s>{d.before}</s><b>{d.after}</b></li> })}</ul>
}

/** Says what another device changed. Stays until closed, and never reports what you did right here. */
export function NoticeCard({ notice: n, device, state, onUndo, onRedo, onDismiss }: { notice: Notice; device: Device; state: State; onUndo: () => void; onRedo: () => void; onDismiss: () => void }) {
  const [open, setOpen] = useState(device === 'laptop')
  const day = device === 'phone' ? state.phone.view : state.cloud
  const other = device === 'phone' ? 'laptop' : 'phone'
  const left = openKeys(day).length + conflictKeys(state.conflicts).length
  const keys = 'keys' in n ? n.keys.filter((k) => day[k]) : []
  let title = '', text = ''
  if (n.kind === 'updated') {
    title = `Yesterday was updated on your ${n.from}`
    text = `${keys.length === 1 ? describe(keys[0], day).after : `${keys.length} changes`}.`
    if (left && device === 'phone' && !conflictKeys(state.conflicts).length) text += ` ${left} still to check.`
  } else if (n.kind === 'match') {
    title = 'Your phone and laptop match'
    text = n.matched.length === 1 ? `Both say: ${describe(n.matched[0], day).after}. We kept one.` : `${n.matched.length} answers were the same on both. We kept one of each.`
  } else if (n.kind === 'combined') {
    title = 'Changes from both devices were combined'
    text = 'They were about different entries, so nothing was replaced.'
  } else if (n.kind === 'chosen') {
    title = `You settled this on your ${n.from}`
    text = `Here too: ${describe(n.key, day).after}.`
  } else if (n.kind === 'undone') {
    title = `Changes were undone on your ${n.from}`
    text = 'Yesterday is back to how it was, with the timer running.'
  } else if (n.kind === 'redone') {
    title = `Changes are back`
    text = `You restored them on your ${n.from}.`
  } else {
    title = 'Still on your client call?'
    text = 'Your planned block ended at 17:00 and the timer is still running.'
  }
  const Icon = n.kind === 'match' ? IconCheck : n.kind === 'undone' ? IconArrowBackUp : n.kind === 'reminder' ? IconBellRinging : other === 'laptop' ? IconDeviceLaptop : IconDeviceMobile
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
          ? <><Group gap={8} mt={10}><Button size="xs" onClick={onDismiss}>End at 17:00</Button><Button size="xs" variant="default" onClick={onDismiss}>Keep going</Button></Group><p className="example">Example. Nothing in your record changes.</p></>
          : (keys.length > 0 && device === 'phone') || canUndo || (n.kind === 'undone' && state.undone)
            ? <Group gap={8} mt={10}>
                {keys.length > 0 && device === 'phone' && <Button size="xs" variant="default" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Hide changes' : 'See changes'}</Button>}
                {canUndo && !offline && <Button size="xs" variant="subtle" onClick={onUndo}>Undo</Button>}
                {n.kind === 'undone' && state.undone && !offline && <Button size="xs" variant="default" onClick={onRedo}>Bring them back</Button>}
              </Group> : null}
      </div>
      <CloseButton size="sm" aria-label="Close message" onClick={onDismiss} />
    </section>
  )
}
