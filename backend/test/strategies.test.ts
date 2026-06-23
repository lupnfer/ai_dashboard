import { describe, it, expect } from 'vitest'
import { AutoCategoryStrategy, ManualCategoryStrategy } from '../src/markets/strategies.js'

describe('AutoCategoryStrategy', () => {
  const allowed = ['作业类', '业务类', '工具类']
  // Resolver matches by key (work/business/tool) or by name (Chinese)
  const keyToName: Record<string, string> = { work: '作业类', business: '业务类', tool: '工具类' }
  const resolver = (v: string) => (allowed.includes(v) ? v : keyToName[v] ?? null)
  const s = new AutoCategoryStrategy(resolver, () => allowed)

  it('derives category from metadata.category by name (Chinese)', () => {
    expect(s.deriveCategory({ metadata: { category: '业务类' } } as any)).toBe('业务类')
  })
  it('derives category from metadata.category by key (English)', () => {
    expect(s.deriveCategory({ metadata: { category: 'work' } } as any)).toBe('作业类')
    expect(s.deriveCategory({ metadata: { category: 'business' } } as any)).toBe('业务类')
    expect(s.deriveCategory({ metadata: { category: 'tool' } } as any)).toBe('工具类')
  })
  it('returns null when category missing', () => {
    expect(s.deriveCategory({ metadata: {} } as any)).toBeNull()
  })
  it('returns null for unknown category', () => {
    expect(s.deriveCategory({ metadata: { category: 'unknown' } } as any)).toBeNull()
  })
  it('lists allowed categories', () => {
    expect(s.allowedCategories()).toEqual(['作业类', '业务类', '工具类'])
  })
})

describe('ManualCategoryStrategy', () => {
  const s = new ManualCategoryStrategy(() => ['通用', '软件架构'])
  it('deriveCategory always null (manual)', () => {
    expect(s.deriveCategory({ metadata: {} } as any)).toBeNull()
  })
  it('validateManual accepts allowed', () => {
    expect(s.validateManual('通用')).toBe('通用')
  })
  it('validateManual rejects unknown', () => {
    expect(() => s.validateManual('nope')).toThrow()
  })
})
