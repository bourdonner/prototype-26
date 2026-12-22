/** Moves the focus to the open question. Both screens share one page here, so a change arriving on one must not take the focus from the other. */
export function focusQuestion(root: HTMLElement | null) {
  const at = document.activeElement?.closest('.laptop, .phone'), mine = root?.closest('.laptop, .phone')
  if (at && at !== mine) return
  root?.querySelector<HTMLElement>('[data-question]')?.focus({ preventScroll: true })
}
