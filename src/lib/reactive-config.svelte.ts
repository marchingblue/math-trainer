import type { ProblemSpaceConfig } from './domain'

class ConfigHolder {
  value = $state<ProblemSpaceConfig>({
    name: 'Testowy',
    operations: ['add', 'subtract'],
    left: { min: 10, max: 30 },
    right: { min: 1, max: 9 },
    carry: 'any',
    divisionExact: true,
    bothOrders: false,
    weights: { add: 70, subtract: 30 },
  })
}

/** Prawdziwy proxy Svelte 5 — dokładnie taki, jakiego używa CreatorForm. */
export function createReactiveConfig(): ProblemSpaceConfig {
  return new ConfigHolder().value
}
