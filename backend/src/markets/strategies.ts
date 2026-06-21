import type { CategoryStrategy, RawItem } from './types.js'

export class AutoCategoryStrategy implements CategoryStrategy {
  constructor(private allowed: string[]) {}
  deriveCategory(raw: RawItem): string | null {
    const cat = raw.metadata?.category
    return typeof cat === 'string' && this.allowed.includes(cat) ? cat : null
  }
  allowedCategories(): string[] {
    return [...this.allowed]
  }
}

export class ManualCategoryStrategy implements CategoryStrategy {
  constructor(private loader: () => string[]) {}
  deriveCategory(_raw: RawItem): string | null {
    return null
  }
  validateManual(value: string): string {
    if (!this.loader().includes(value)) throw new Error(`非法类别: ${value}`)
    return value
  }
  allowedCategories(): string[] {
    return this.loader()
  }
}
