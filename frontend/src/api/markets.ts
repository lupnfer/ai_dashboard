import { apiGet, apiPost, apiPatch, apiDelete, apiUpload } from './client'

export interface Item { id: number; name: string; description: string | null; category: string | null; repo_url: string | null; file_path: string | null; storage_path: string | null; metadata: Record<string, unknown> | null; scanned_at: string | null }
export interface ListResult { items: Item[]; total: number; page: number; size: number }
export interface Category { id: number; name: string; key: string | null; sort_order: number }
export interface Source { id: number; repo_url: string; root_folder: string; last_scanned_at: string | null }

export const marketApi = (market: string) => ({
  list: (params: { category?: string; q?: string; page?: number; size?: number }) => {
    const qs = new URLSearchParams()
    if (params.category) qs.set('category', params.category)
    if (params.q) qs.set('q', params.q)
    if (params.page) qs.set('page', String(params.page))
    if (params.size) qs.set('size', String(params.size))
    return apiGet<ListResult>(`/api/markets/${market}/items?${qs.toString()}`)
  },
  get: (id: number) => apiGet<Item>(`/api/markets/${market}/items/${id}`),
  categorize: (id: number, category: string) => apiPatch<Item>(`/api/markets/${market}/items/${id}`, { category }),
  remove: (id: number) => apiDelete(`/api/markets/${market}/items/${id}`),
  categories: () => apiGet<Category[]>(`/api/markets/${market}/categories`),
  addCategory: (name: string, key?: string) => apiPost(`/api/markets/${market}/categories`, { name, key }),
  updateCategory: (id: number, patch: { name?: string; key?: string | null }) => apiPatch<Category>(`/api/markets/${market}/categories/${id}`, patch),
  removeCategory: (id: number) => apiDelete(`/api/markets/${market}/categories/${id}`),
  sources: () => apiGet<Source[]>(`/api/markets/${market}/sources`),
  addSource: (repo_url: string, root_folder: string) => apiPost<Source>(`/api/markets/${market}/sources`, { repo_url, root_folder }),
  scan: (id: number) => apiPost<{ scanned: number; added: number; updated: number; skipped: number; errors: { path: string; reason: string }[]; rateLimited?: boolean }>(`/api/markets/${market}/sources/${id}/scan`),
  removeSource: (id: number) => apiDelete(`/api/markets/${market}/sources/${id}`),
  uploadTool: (form: FormData) => apiUpload<Item>(`/api/markets/${market}/items`, form),
})
