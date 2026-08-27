import { describe, it, expect } from 'vitest'
import { parseHash } from './router.svelte'

describe('hash-router zakładek Home', () => {
  it('parsuje ścieżki do zakładek', () => {
    expect(parseHash('#/postepy')).toBe('progress')
    expect(parseHash('#/worksheety')).toBe('worksheets')
    expect(parseHash('#/zestawy')).toBe('sets')
  })

  it('pusty, krótki albo nieznany hash → zestawy (domyślna)', () => {
    expect(parseHash('')).toBe('sets')
    expect(parseHash('#')).toBe('sets')
    expect(parseHash('#/')).toBe('sets')
    expect(parseHash('#/nieznana')).toBe('sets')
    // tokeny Supabase przychodzą w hashu (#access_token=…) — to nie jest trasa
    expect(parseHash('#access_token=abc')).toBe('sets')
  })

  it('toleruje końcowy slash i query w haśle', () => {
    expect(parseHash('#/postepy/')).toBe('progress')
    expect(parseHash('#/postepy?x=1')).toBe('progress')
  })
})
