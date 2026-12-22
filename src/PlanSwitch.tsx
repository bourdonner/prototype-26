import { Button } from '@mantine/core'
import { IconEye, IconEyeOff } from '@tabler/icons-react'

/** Leaves only what was recorded on past days. The plan for today stays. */
export const PlanSwitch = ({ hidden, onChange }: { hidden: boolean; onChange: (v: boolean) => void }) => (
  <Button className="plan-switch" size="xs" variant="default" leftSection={hidden ? <IconEye size={16} aria-hidden="true" /> : <IconEyeOff size={16} aria-hidden="true" />} onClick={() => onChange(!hidden)}>{hidden ? 'Show' : 'Hide'} previously planned</Button>
)
