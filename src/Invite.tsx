import { CloseButton } from '@mantine/core'
import { Sky } from './Sky'
import { CLIENT, dur, money, planned } from './model'
import type { ReviewState } from './Review'

/** Today is offered, not opened. A small card floats over the page, which stays bright and usable. The whole card opens the plan, and X puts it away. */
export function Invite({ r, onOpen, onClose }: { r: ReviewState; onOpen: () => void; onClose: () => void }) {
  const total = planned(r.today)
  return (
    <section className="invite" aria-label="Plan today" onKeyDown={(e) => e.key === 'Escape' && onClose()}>
      <button onClick={onOpen}>
        <Sky turn="sunrise" />
        <b>Plan what is coming today</b>
        <small>{total ? `${dur(total)} planned, ${money(total)} for ${CLIENT}` : 'Nothing planned yet'}</small>
      </button>
      <CloseButton size="lg" aria-label="Dismiss" onClick={onClose} />
    </section>
  )
}
