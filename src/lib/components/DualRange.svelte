<script lang="ts">
  let {
    min = 1,
    max = 100,
    valueMin,
    valueMax,
    onChange,
    label = 'Zakres',
  }: {
    min?: number
    max?: number
    valueMin: number
    valueMax: number
    onChange: (valueMin: number, valueMax: number) => void
    label?: string
  } = $props()

  let trackEl = $state<HTMLDivElement | null>(null)
  let dragging: 'min' | 'max' | null = $state(null)

  function pct(v: number): number {
    return ((v - min) / (max - min)) * 100
  }

  function valueAt(clientX: number): number {
    if (!trackEl) return valueMin
    const rect = trackEl.getBoundingClientRect()
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width))
    return Math.round(min + ratio * (max - min))
  }

  function startDrag(which: 'min' | 'max') {
    dragging = which
  }

  $effect(() => {
    if (!dragging || !trackEl) return
    // handler czyta bieżące wartości przez domknięcie — nie są trackowane,
    // bo move/up są wywoływane dopiero po wykonaniu efektu
    const move = (e: PointerEvent) => {
      const v = valueAt(e.clientX)
      if (dragging === 'min') onChange(Math.min(v, valueMax), valueMax)
      else onChange(valueMin, Math.max(v, valueMin))
    }
    const up = () => (dragging = null)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
  })

  function onTrackDown(e: PointerEvent) {
    const v = valueAt(e.clientX)
    // przesuń bliższy uchwyt
    if (Math.abs(v - valueMin) <= Math.abs(valueMax - v)) {
      onChange(Math.min(v, valueMax), valueMax)
      startDrag('min')
    } else {
      onChange(valueMin, Math.max(v, valueMin))
      startDrag('max')
    }
  }
</script>

<div class="select-none">
  <div class="flex items-baseline justify-between">
    <span class="text-xs font-medium tracking-wider text-zinc-500">{label}</span>
    <span class="text-sm font-medium text-accent tabular-nums">
      {valueMin} – {valueMax}
    </span>
  </div>
  <div
    bind:this={trackEl}
    role="presentation"
    class="relative mt-5 h-6 touch-none cursor-pointer"
    onpointerdown={onTrackDown}
  >
    <!-- ścieżka: cienka, w stylu pi -->
    <div class="absolute top-1/2 h-1 w-full -translate-y-1/2 rounded-full bg-edge"></div>
    <!-- wypełnienie między uchwytami -->
    <div
      class="absolute top-1/2 h-1 -translate-y-1/2 rounded-full bg-accent/80"
      style="left: {pct(valueMin)}%; right: {100 - pct(valueMax)}%"
    ></div>
    <!-- uchwyt min -->
    <div
      role="slider"
      aria-label="{label} — od"
      aria-valuenow={valueMin}
      aria-valuemin={min}
      aria-valuemax={valueMax}
      tabindex="0"
      onpointerdown={(e) => {
        e.stopPropagation()
        startDrag('min')
      }}
      onkeydown={(e) => {
        if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') onChange(Math.max(min, valueMin - 1), valueMax)
        if (e.key === 'ArrowRight' || e.key === 'ArrowUp') onChange(Math.min(valueMax, valueMin + 1), valueMax)
      }}
      class="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 cursor-grab touch-none rounded-full border-2 border-accent bg-accent shadow-[0_0_0_3px_rgba(120,134,173,0.15)] transition-transform active:scale-110 active:cursor-grabbing"
      style="left: {pct(valueMin)}%"
    ></div>
    <!-- uchwyt max -->
    <div
      role="slider"
      aria-label="{label} — do"
      aria-valuenow={valueMax}
      aria-valuemin={valueMin}
      aria-valuemax={max}
      tabindex="0"
      onpointerdown={(e) => {
        e.stopPropagation()
        startDrag('max')
      }}
      onkeydown={(e) => {
        if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') onChange(valueMin, Math.max(valueMin, valueMax - 1))
        if (e.key === 'ArrowRight' || e.key === 'ArrowUp') onChange(valueMin, Math.min(max, valueMax + 1))
      }}
      class="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 cursor-grab touch-none rounded-full border-2 border-accent bg-accent shadow-[0_0_0_3px_rgba(120,134,173,0.15)] transition-transform active:scale-110 active:cursor-grabbing"
      style="left: {pct(valueMax)}%"
    ></div>
  </div>
  <div class="mt-1 flex justify-between text-[11px] text-zinc-600 tabular-nums">
    <span>{min}</span>
    <span>{max}</span>
  </div>
</div>
