import { useRef } from 'react'

/** An empty field shows a suggestion. Tab writes it, and the next Tab moves on as usual, also when the suggestion was erased. */
export function useSuggestion(value: string, suggestion: string, write: (v: string) => void) {
  const used = useRef(false)
  return {
    placeholder: suggestion,
    'aria-description': `Press Tab to use “${suggestion}”`,
    rightSection: value ? null : <kbd className="tab-key" aria-hidden="true">Tab</kbd>,
    rightSectionWidth: value ? undefined : 52,
    rightSectionPointerEvents: 'none' as const,
    onBlur: () => { used.current = false },
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key !== 'Tab' || e.shiftKey || value || used.current) return
      e.preventDefault(); used.current = true; write(suggestion)
    },
  }
}
