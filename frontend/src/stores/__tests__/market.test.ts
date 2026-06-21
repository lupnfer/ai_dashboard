import { describe, it, expect, beforeEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { createMarketStore } from '../market'

vi.mock('../../api/markets', () => ({
  marketApi: (market: string) => ({
    list: vi.fn().mockResolvedValue({ items: [{ id: 1, name: 'a', description: null, category: '作业类', repo_url: null, file_path: null, storage_path: null, metadata: null }], total: 1, page: 1, size: 24 }),
    categories: vi.fn().mockResolvedValue([{ id: 1, name: '作业类', sort_order: 0 }]),
    sources: vi.fn().mockResolvedValue([]),
    categorize: vi.fn(),
  }),
}))

describe('createMarketStore', () => {
  beforeEach(() => setActivePinia(createPinia()))
  it('loads items and categories', async () => {
    const store = createMarketStore('skills')()
    await store.load()
    expect(store.items).toHaveLength(1)
    expect(store.categories.map((c) => c.name)).toEqual(['作业类'])
  })
  it('sets active category and reloads', async () => {
    const store = createMarketStore('skills')()
    await store.load()
    store.setCategory('作业类')
    expect(store.activeCategory).toBe('作业类')
  })
})
