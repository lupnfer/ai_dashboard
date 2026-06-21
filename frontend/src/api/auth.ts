import { apiGet, apiPost } from './client'
export interface User { id: number; username: string }
export const authApi = {
  register: (username: string, password: string) => apiPost<User>('/api/auth/register', { username, password }),
  login: (username: string, password: string) => apiPost<User>('/api/auth/login', { username, password }),
  logout: () => apiPost('/api/auth/logout'),
  me: () => apiGet<User>('/api/auth/me'),
}
