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
    const total = ref(0)
    const loading = ref(false)
    const lastScan = ref<{ scanned: number; added: number; updated: number; skipped: number; errors: { path: string; reason: string }[] } | null>(null)

    async function load() {
      loading.value = true
      try {
        const [list, cats, srcs] = await Promise.all([api.list({ category: activeCategory.value, q: query.value || undefined }), api.categories(), api.sources().catch(() => [])])
        items.value = list.items; total.value = list.total
        categories.value = cats; sources.value = srcs
      } finally { loading.value = false }
    }
    function setCategory(c?: string) { activeCategory.value = c; load() }
    function setQuery(q: string) { query.value = q; load() }

    async function categorize(id: number, category: string) { await api.categorize(id, category); await load() }
    async function remove(id: number) { await api.remove(id); await load() }
    async function addCategory(name: string) { await api.addCategory(name); await load() }
    async function addSource(repo_url: string, root_folder: string) { await api.addSource(repo_url, root_folder); await load() }
    async function scan(id: number) { lastScan.value = await api.scan(id); await load() }
    async function removeSource(id: number) { await api.removeSource(id); await load() }
    async function uploadTool(form: FormData) { await api.uploadTool(form); await load() }

    return { items, categories, sources, activeCategory, query, total, loading, lastScan, load, setCategory, setQuery, categorize, remove, addCategory, addSource, scan, removeSource, uploadTool }
  })
}
