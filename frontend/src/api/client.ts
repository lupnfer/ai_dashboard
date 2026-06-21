async function request<T>(method: string, url: string, body?: unknown, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: body && !(body instanceof FormData) ? { 'Content-Type': 'application/json' } : {},
    body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined,
    credentials: 'include',
    ...init,
  })
  if (!res.ok) {
    const msg = await res.json().catch(() => ({ error: res.statusText }))
    throw new Error((msg as any).error || res.statusText)
  }
  return res.status === 204 ? (undefined as T) : res.json()
}

export const apiGet = <T>(url: string) => request<T>('GET', url)
export const apiPost = <T>(url: string, body?: unknown) => request<T>('POST', url, body)
export const apiPatch = <T>(url: string, body?: unknown) => request<T>('PATCH', url, body)
export const apiDelete = <T>(url: string) => request<T>('DELETE', url)
export const apiUpload = <T>(url: string, form: FormData) => request<T>('POST', url, form)
