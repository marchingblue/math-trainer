import katex from 'katex'
import 'katex/dist/katex.min.css'
import type { Operation } from './domain'

/** Symbole działań w składni TeX (dla KaTeX). */
export const TEX_OP: Record<Operation, string> = {
  add: '+',
  subtract: '-',
  multiply: '\\times',
  divide: '\\div',
}

/**
 * Renderuje wyrażenie LaTeX przez KaTeX do stringa HTML.
 * `displayMode` — tryb display: większe odstępy, pełna skala \dfrac.
 */
export function renderMath(expr: string, displayMode = false): string {
  return katex.renderToString(expr, {
    displayMode,
    throwOnError: false,
    strict: false,
  })
}
