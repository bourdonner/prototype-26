import { useState } from 'react'
import { Button, TextInput } from '@mantine/core'
import { IconAlertTriangleFilled, IconCurrencyDollar, IconFolder, IconSparkles, IconTrash } from '@tabler/icons-react'
import { TimeWheel } from './Wheel'
import { CLIENT, dur, money, RATE, when } from './model'

type Side = { value: number; min?: number; max?: number; base?: number; /** Why other times are not possible */ why?: string; running?: boolean; onChange?: (v: number) => void; onEnd?: () => void }
type Props = {
  kind: string; name: string; from: Side; to: Side
  /** The day the wheels count from */
  day?: number
  /** Nothing was worked, so there are no hours to show */
  empty?: boolean
  length: number; dirty?: boolean; readOnly?: boolean
  /** What is wrong with the block. Quick answers fill the same fields, so there is one Save. */
  problem?: { title: string; ai?: boolean; choices: { label: string; on?: boolean; pick: () => void }[] }
  onSave?: (name: string) => void; onDelete?: () => void; onClose: () => void
}

/** The settings of one block plus its problem, in the panel next to the block. The page behind is never dimmed. */
export function Details({ kind, name: saved, from, to, day = 0, empty, length, dirty, readOnly, problem, onSave, onDelete, onClose }: Props) {
  const [name, setName] = useState(saved)
  const [tried, setTried] = useState(false), blank = !name.trim()
  const changed = dirty || (name.trim() !== '' && name.trim() !== saved)
  const side = (label: string, s: Side) => s.onChange && !s.running && !readOnly
    ? <TimeWheel label={label} value={s.value - day} min={s.min! - day} max={s.max! - day} base={s.base} why={s.why} onChange={(v) => s.onChange!(v + day)} />
    : <div className="fixed-time"><span>{label}</span><b>{s.running ? 'Still running' : when(s.value - day)}</b>{s.running && s.onEnd && <Button size="xs" variant="default" onClick={s.onEnd}>Set end time</Button>}</div>
  return (
      <form className="details" onSubmit={(e) => { e.preventDefault(); if (readOnly) return onClose(); if (blank || !changed) return setTried(true); onSave?.(name.trim()) }}>
        <h2 tabIndex={-1} data-question>{kind}</h2>
        {problem && <div className={problem.ai ? 'd-alert ai' : 'd-alert'} role="group" aria-label={problem.title}>
          <p>{problem.ai ? <IconSparkles size={18} aria-hidden="true" /> : <IconAlertTriangleFilled size={18} aria-hidden="true" />}<b>{problem.title}</b></p>
          <div>{problem.choices.map((c) => <button type="button" key={c.label} aria-pressed={!!c.on} onClick={c.pick}>{c.label}</button>)}</div>
        </div>}
        <TextInput label="Description" value={name} readOnly={readOnly} error={tried && blank && 'Description required'} maxLength={60} onChange={(e) => setName(e.currentTarget.value)} />
        <div className="d-tags"><span><IconFolder size={16} aria-hidden="true" />{CLIENT}</span><span><IconCurrencyDollar size={16} aria-hidden="true" />Billable, ${RATE}/h</span></div>
        {!empty && <div className="wheels">{side('From', from)}{side('To', to)}</div>}
        <p className="d-sum"><span>Duration</span><b>{dur(length)}</b><span>{money(length)}</span></p>
        {!readOnly && <div className="d-end">{onDelete && <Button variant="default" leftSection={<IconTrash size={16} />} onClick={onDelete}>Delete</Button>}<Button type="submit" flex={1}>Save</Button></div>}
        {tried && !blank && !changed && <p className="err" role="alert">No changes to save.</p>}
      </form>
  )
}
