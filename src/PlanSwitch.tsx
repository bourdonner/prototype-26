import { Button } from '@mantine/core'
import { IconEye, IconEyeOff } from '@tabler/icons-react'

/** Leaves only what was recorded on past days. The plan for today stays. */
export const PlanSwitch = ({ hidden, onChange }: { hidden: boolean; onChange: (v: boolean) => void }) => (
  <Button className="plan-switch" size="xs" variant="default" leftSection={hidden ? <IconEye size={16} aria-hidden="true" /> : <IconEyeOff size={16} aria-hidden="true" />} onClick={() => onChange(!hidden)}>{hidden ? 'Show' : 'Hide'}&nbsp;<span className="more-words">previously&nbsp;</span>planned</Button>
)

/** The same choice inside the check, next to the title of the column. The other button takes the focus, because this one leaves. */
export const PlanToggle = ({ hidden, onChange }: { hidden: boolean; onChange: (v: boolean) => void }) => (
  <Button className="plan-toggle" size="compact-sm" variant="default" aria-label={hidden ? 'Show planned' : 'Hide planned'} leftSection={hidden ? <IconEye size={14} aria-hidden="true" /> : <IconEyeOff size={14} aria-hidden="true" />}
    onClick={(e) => { const head = e.currentTarget.closest('.tl-head'); onChange(!hidden); setTimeout(() => head?.querySelector<HTMLElement>('.plan-toggle')?.focus()) }}>{hidden ? 'Show planned' : 'Hide'}</Button>
)
