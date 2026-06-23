<template>
  <div id="app-root">
    <TopBar />
    <RouterView :key="$route.params.market as string" />
  </div>
</template>

<script setup lang="ts">
import { onMounted } from 'vue'
import { RouterView } from 'vue-router'
import { useAuthStore } from './stores/auth'
import TopBar from './components/TopBar.vue'

const auth = useAuthStore()
onMounted(() => auth.fetchMe())
</script>
