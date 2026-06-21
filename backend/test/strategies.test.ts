import { describe, it, expect } from 'vitest'
import { AutoCategoryStrategy, ManualCategoryStrategy } from '../src/markets/strategies.js'

describe('AutoCategoryStrategy', () => {
  const s = new AutoCategoryStrategy(['作业类', '业务类', '工具类'])
  it('derives category from metadata.category', () => {
    expect(s.deriveCategory({ metadata: { category: '业务类' } } as any)).toBe('业务类')
  })
  it('returns null when category missing', () => {
    expect(s.deriveCategory({ metadata: {} } as any)).toBeNull()
  })
  it('returns null for unknown category', () => {
    expect(s.deriveCategory({ metadata: { category: '未知' } } as any)).toBeNull()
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
