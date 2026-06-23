import type { CategoryStrategy, RawItem } from './types.js'

export class AutoCategoryStrategy implements CategoryStrategy {
  constructor(
    private resolver: (value: string) => string | null,
    private allowedLoader: () => string[],
  ) {}
  deriveCategory(raw: RawItem): string | null {
    const cat = raw.metadata?.category
    if (typeof cat !== 'string') return null
    return this.resolver(cat)
  }
  allowedCategories(): string[] {
    return this.allowedLoader()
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
