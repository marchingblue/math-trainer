<script lang="ts">
  import { renderMath, TEX_OP } from '../math'
  import type { Problem } from '../domain'

  let {
    problem,
    mode = 'inline',
    showAnswer = false,
    size = 'lg',
    answerGuide = false,
  }: {
    problem: Problem
    mode?: 'inline' | 'written'
    showAnswer?: boolean
    size?: 'sm' | 'lg'
    /** pisemnie: pusta kreska tam, gdzie wpisać odpowiedź (kartka do druku) */
    answerGuide?: boolean
  } = $props()

  const fontClass = $derived(
    size === 'lg'
      ? 'text-[clamp(2.25rem,8vw,4.5rem)]'
      : 'text-[clamp(1.15rem,3vw,1.6rem)]'
  )

  const op = $derived(TEX_OP[problem.op])

  /** Tryb pisemny (kolumnowo) przez array KaTeX z hline. */
  const writtenTex = $derived.by(() => {
    if (problem.op === 'divide') {
      // dzielenie: zapis ułamkowy
      const frac = `\\dfrac{${problem.left}}{${problem.right}}`
      if (showAnswer) return `${frac} = ${problem.answer}`
      if (answerGuide) return `${frac} = \\underline{\\hspace{1.4em}}`
      return frac
    }
    const answerRow = showAnswer
      ? `\\\\ ${problem.answer}`
      : answerGuide
        ? '\\\\ \\underline{\\hspace{1.4em}}'
        : ''
    return `\\begin{array}{r} ${problem.left} \\\\ ${op} ${problem.right} \\\\ \\hline ${answerRow} \\end{array}`
  })

  const inlineTex = $derived(
    `${problem.left} ${op} ${problem.right}${showAnswer ? ` = ${problem.answer}` : ''}`
  )
</script>

{#if mode === 'inline'}
  <span class="{fontClass} leading-none tabular-nums">{@html renderMath(inlineTex)}</span>
{:else}
  <div class="{fontClass} leading-none tabular-nums">{@html renderMath(writtenTex, true)}</div>
{/if}
