<template>
  <nav class="tabs">
    <RouterLink v-for="m in markets" :key="m.id" :to="`/${m.id}`" active-class="active">{{ m.label }}</RouterLink>
  </nav>
</template>

<script setup lang="ts">
const markets = [
  { id: 'skills', label: 'Skills 市场' },
  { id: 'specs', label: 'Spec 市场' },
  { id: 'tools', label: '小工具市场' },
]
</script>
