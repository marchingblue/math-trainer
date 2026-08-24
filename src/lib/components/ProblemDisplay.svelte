<script lang="ts">
  import { renderMath, TEX_OP } from '../math'
  import { hiddenSlot, resultOf, type Problem } from '../domain'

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
  const slot = $derived(hiddenSlot(problem))

  /**
   * Luka w działaniu: podkreślony blank zamiast liczby; po odsłonięciu — sama
   * wartość. Na wydruku (answerGuide) blank jest szerszy, żeby było gdzie pisać.
   */
  const gapTex = $derived(
    showAnswer ? String(problem.answer) : '\\underline{\\hspace{1.4em}}'
  )

  const inlineTex = $derived.by(() => {
    if (slot === 'left') {
      return `${gapTex} ${op} ${problem.right} = ${resultOf(problem)}`
    }
    if (slot === 'right') {
      return `${problem.left} ${op} ${gapTex} = ${resultOf(problem)}`
    }
    // klasycznie: wyniku nie pokazujemy dopóki nie nadejdzie reveal
    return `${problem.left} ${op} ${problem.right}${showAnswer ? ` = ${problem.answer}` : ''}`
  })

  /** Tryb pisemny (kolumnowo) przez array KaTeX z hline. */
  const writtenTex = $derived.by(() => {
    // luka w działaniu nie ma sensu w zapisie kolumnowym — równanie z luką
    if (slot !== 'answer') {
      const g = showAnswer ? String(problem.answer) : '\\underline{\\hspace{2em}}'
      const lhs =
        slot === 'left' ? `${g} ${op} ${problem.right}` : `${problem.left} ${op} ${g}`
      return `${lhs} = ${resultOf(problem)}`
    }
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
</script>

{#if mode === 'inline'}
  <span class="{fontClass} leading-none tabular-nums">{@html renderMath(inlineTex)}</span>
{:else}
  <div class="{fontClass} leading-none tabular-nums">{@html renderMath(writtenTex, true)}</div>
{/if}
