import { Tooltip } from '@mantine/core'
import { IconSparkles } from '@tabler/icons-react'

/** The icon on a block, and why it is there. The button around it already says the same to a screen reader. */
export function Why({ title, text, ai }: { title: string; text?: string; ai?: boolean }) {
  return (
    <Tooltip classNames={{ tooltip: "why" }} label={<><b>{title}</b>{text && <span>{text}</span>}</>} withArrow openDelay={120} position="top" events={{ hover: true, focus: false, touch: false }}>
      <i aria-hidden="true">{ai ? <IconSparkles size={14} /> : '!'}</i>
    </Tooltip>
  )
}
