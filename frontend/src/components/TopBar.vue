<template>
  <header class="topbar">
    <span class="title">信息看板</span>
    <MarketTabs />
    <div class="user">
      <template v-if="auth.user">
        <span>{{ auth.user.username }}</span>
        <button @click="auth.logout()">登出</button>
      </template>
      <template v-else>
        <RouterLink to="/login">登录</RouterLink>
      </template>
    </div>
  </header>
</template>

<script setup lang="ts">
import { useAuthStore } from '../stores/auth'
import MarketTabs from './MarketTabs.vue'
const auth = useAuthStore()
</script>
