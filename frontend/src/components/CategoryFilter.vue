<template>
  <aside class="filter">
    <div
      :class="{ active: !active }"
      @click="$emit('select', undefined)"
    >全部</div>
    <div
      v-for="c in categories"
      :key="c.id"
      :class="{ active: active === c.name }"
      @click="$emit('select', active === c.name ? undefined : c.name)"
    >{{ c.name }}</div>
    <div
      class="uncategorized"
      :class="{ active: active === '__none__' }"
      @click="$emit('select', active === '__none__' ? undefined : '__none__')"
    >未分类</div>
  </aside>
</template>

<script setup lang="ts">
import type { Category } from '../api/markets'
defineProps<{ categories: Category[]; active?: string }>()
defineEmits<{ (e: 'select', c?: string): void }>()
</script>

<style scoped>
.uncategorized {
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px solid var(--line) !important;
}
</style>
