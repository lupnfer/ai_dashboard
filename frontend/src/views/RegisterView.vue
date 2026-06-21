<template>
  <form @submit.prevent="onSubmit">
    <h2>注册</h2>
    <input v-model="username" placeholder="用户名" />
    <input v-model="password" type="password" placeholder="密码（至少6位）" />
    <button type="submit">注册</button>
    <p v-if="error">{{ error }}</p>
    <RouterLink to="/login">去登录</RouterLink>
  </form>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '../stores/auth'

const username = ref(''), password = ref(''), error = ref('')
const auth = useAuthStore(), router = useRouter()
async function onSubmit() {
  error.value = ''
  try { await auth.register(username.value, password.value); router.push('/skills') }
  catch (e: any) { error.value = e.message }
}
</script>
