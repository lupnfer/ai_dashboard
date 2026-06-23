import { getDb } from '../db/db.js'
import { loadToken } from '../config.js'
import { GitHubClient } from '../services/github.js'
import { GitHubScanner } from './providers/github-scanner.js'
import { UploadProvider } from './providers/upload-provider.js'
import { AutoCategoryStrategy, ManualCategoryStrategy } from './strategies.js'
import type { MarketConfig } from './types.js'

let configs: Record<string, MarketConfig> | null = null

function dbCategories(market: string): string[] {
  return (getDb().prepare('SELECT name FROM categories WHERE market=? ORDER BY sort_order').all(market) as { name: string }[]).map((r) => r.name)
}

function makeAutoResolver(market: string): (value: string) => string | null {
  return (value: string) => {
    const row = getDb().prepare(
      'SELECT name FROM categories WHERE market=? AND (key=? OR name=?)'
    ).get(market, value, value) as { name: string } | undefined
    return row?.name ?? null
  }
}

export function getMarket(name: string): MarketConfig {
  if (!configs) {
    const client = new GitHubClient(loadToken())
    configs = {
      skills: { name: 'skills', sourceProvider: new GitHubScanner(client, ['.yaml', '.yml', 'SKILL.md']), categoryStrategy: new AutoCategoryStrategy(makeAutoResolver('skills'), () => dbCategories('skills')) },
      specs: { name: 'specs', sourceProvider: new GitHubScanner(client, ['.md']), categoryStrategy: new ManualCategoryStrategy(() => dbCategories('specs')) },
      tools: { name: 'tools', sourceProvider: new UploadProvider(), categoryStrategy: new ManualCategoryStrategy(() => dbCategories('tools')) },
    }
  }
  return configs[name]
}
