import { CloseButton } from '@mantine/core'
import { CLIENT, dur, money } from './model'
import type { ReviewState } from './Review'
import { Sky } from './Sky'

/** The end of Check yesterday, on both screens: the total, and the same way out as the other dialogs. */
export function Checked({ r, onDone }: { r: Pick<ReviewState, 'saved'>; onDone: () => void }) {
  return (
    <div className="checked">
      <div className="scene">
      <CloseButton className="leave" size="lg" aria-label="Close" onClick={onDone} />
      <Sky turn="from-yesterday" done />
      <div className="say">
      <h2 tabIndex={-1} data-question>Yesterday is checked</h2>
      <div className="big">{dur(r.saved)} recorded<span>{money(r.saved)} for {CLIENT}</span></div>
      </div></div>
    </div>
  )
}
