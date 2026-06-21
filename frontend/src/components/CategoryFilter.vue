<template>
  <aside class="filter">
    <div v-for="c in categories" :key="c.id" :class="{ active: active === c.name }" @click="$emit('select', active === c.name ? undefined : c.name)">{{ c.name }}</div>
  </aside>
</template>

<script setup lang="ts">
import type { Category } from '../api/markets'
defineProps<{ categories: Category[]; active?: string }>()
defineEmits<{ (e: 'select', c?: string): void }>()
</script>
