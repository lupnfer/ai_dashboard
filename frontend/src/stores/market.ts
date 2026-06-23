import { defineStore } from 'pinia'
import { ref } from 'vue'
import { marketApi, type Item, type Category, type Source } from '../api/markets'

export function createMarketStore(market: string) {
  return defineStore(`market-${market}`, () => {
    const api = marketApi(market)
    const items = ref<Item[]>([])
    const categories = ref<Category[]>([])
    const sources = ref<Source[]>([])
    const activeCategory = ref<string | undefined>(undefined)
    const query = ref('')
    const page = ref(1)
    const pageSize = ref(24)
    const total = ref(0)
    const loading = ref(false)
    const scanning = ref(false)
    const error = ref<string | null>(null)
    const lastScan = ref<{ scanned: number; added: number; updated: number; skipped: number; errors: { path: string; reason: string }[]; rateLimited?: boolean } | null>(null)

    async function load() {
      loading.value = true
      error.value = null
      try {
        const [list, cats, srcs] = await Promise.all([
          api.list({ category: activeCategory.value, q: query.value || undefined, page: page.value, size: pageSize.value }),
          api.categories(),
          api.sources().catch(() => []),
        ])
        items.value = list.items; total.value = list.total
        categories.value = cats; sources.value = srcs
      } catch (e: any) {
        error.value = e.message
      } finally { loading.value = false }
    }
    function setCategory(c?: string) { activeCategory.value = c; page.value = 1; load() }
    function setQuery(q: string) { query.value = q; page.value = 1; load() }
    function setPage(p: number) { page.value = p; load() }

    async function categorize(id: number, category: string) { await api.categorize(id, category); await load() }
    async function remove(id: number) { await api.remove(id); await load() }
    async function addCategory(name: string, key?: string) { await api.addCategory(name, key); await load() }
    async function updateCategory(id: number, patch: { name?: string; key?: string | null }) { await api.updateCategory(id, patch); await load() }
    async function removeCategory(id: number) { await api.removeCategory(id); await load() }
    async function addSource(repo_url: string, root_folder: string) { await api.addSource(repo_url, root_folder); await load() }
    async function scan(id: number) {
      scanning.value = true
      try {
        lastScan.value = await api.scan(id)
        // Reset category filter so newly scanned items (which may have null category) are visible
        activeCategory.value = undefined
        page.value = 1
        await load()
      } catch (e: any) {
        error.value = e.message
      } finally {
        scanning.value = false
      }
    }
    async function removeSource(id: number) { await api.removeSource(id); await load() }
    async function uploadTool(form: FormData) { await api.uploadTool(form); await load() }

    return { items, categories, sources, activeCategory, query, page, pageSize, total, loading, scanning, error, lastScan, load, setCategory, setQuery, setPage, categorize, remove, addCategory, updateCategory, removeCategory, addSource, scan, removeSource, uploadTool }
  })
}
