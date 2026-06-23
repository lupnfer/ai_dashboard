import { defineStore } from 'pinia'
import { ref } from 'vue'
import { authApi, type User } from '../api/auth'

export const useAuthStore = defineStore('auth', () => {
  const user = ref<User | null>(null)
  const loading = ref(false)

  async function fetchMe() {
    try { user.value = await authApi.me() } catch { user.value = null }
  }
  async function login(username: string, password: string) {
    user.value = await authApi.login(username, password)
  }
  async function register(username: string, password: string) {
    user.value = await authApi.register(username, password)
  }
  async function logout() {
    await authApi.logout(); user.value = null
  }
  const isAuthed = () => user.value !== null

  return { user, loading, fetchMe, login, register, logout, isAuthed }
})
