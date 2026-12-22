import { useState } from 'react'
import { Button, Group, Slider } from '@mantine/core'
import { IconSparkles } from '@tabler/icons-react'
import { clock, dur, type Block } from './model'
import { splitBlock, twoTasks } from './plan'

/** A block that names two tasks ends up as one entry, and nobody can tell later how long each one took. */
export function SplitTask({ plan, kept, onKeep, onApply }: { plan: Block[]; kept: string[]; onKeep: (label: string) => void; onApply: (next: Block[], text: string) => void }) {
  const [done, setDone] = useState<{ before: Block[]; after: Block[] } | null>(null)
  const block = plan.find((b) => twoTasks(b) && !kept.includes(b.label))
  if (done && done.after === plan) return <div className="split done"><p role="status">Block split into 2 tasks.</p><Button size="xs" variant="default" onClick={() => { onApply(done.before, 'Split undone'); setDone(null) }}>Undo</Button></div>
  if (!block) return null
  return <Proposal key={block.id + block.label + block.start + block.end} block={block} onKeep={() => onKeep(block.label)} onSplit={(at) => { const after = splitBlock(plan, block, at); onApply(after, `${block.label} split into 2 tasks`); setDone({ before: plan, after }) }} />
}

function Proposal({ block, onKeep, onSplit }: { block: Block; onKeep: () => void; onSplit: (at: number) => void }) {
  const [at, setAt] = useState(Math.round((block.start + block.end) / 2 / 15) * 15)
  const [first, second] = twoTasks(block)!
  return (
    <div className="split" role="group" aria-label="Split this block">
      <div className="split-top"><IconSparkles size={20} aria-hidden="true" /><div><b>2 tasks planned in one block</b><p>{block.label}. One entry does not show the hours of each task.</p></div></div>
      <ul>{[[first, block.start, at], [second, at, block.end]].map(([label, from, to]) => <li key={String(label)}><span><b>{label}</b><small>{clock(+from)} to {clock(+to)}</small></span><span>{dur(+to - +from)}</span></li>)}</ul>
      <Slider thumbLabel="Time where the second task starts" label={null} min={block.start} max={block.end} domain={[block.start, block.end]} step={15} value={at} onChange={(v) => setAt(Math.min(block.end - 15, Math.max(block.start + 15, v)))} thumbProps={{ 'aria-valuetext': clock(at) }} />
      <Group gap={8}><Button variant="default" onClick={onKeep}>Keep as one</Button><Button variant="default" flex={1} onClick={() => onSplit(at)}>Split into 2 tasks</Button></Group>
    </div>
  )
}
