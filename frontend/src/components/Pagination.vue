<template>
  <div v-if="totalPages > 1" class="pagination">
    <button :disabled="page <= 1" @click="$emit('set', page - 1)">‹</button>
    <button v-for="p in pages" :key="p" :class="{ active: p === page }" @click="$emit('set', p)">{{ p }}</button>
    <button :disabled="page >= totalPages" @click="$emit('set', page + 1)">›</button>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
const props = defineProps<{ page: number; total: number; pageSize: number }>()
defineEmits<{ (e: 'set', p: number): void }>()
const totalPages = computed(() => Math.max(1, Math.ceil(props.total / props.pageSize)))
const pages = computed(() => {
  const arr: number[] = []
  const start = Math.max(1, props.page - 2)
  const end = Math.min(totalPages.value, start + 4)
  for (let i = start; i <= end; i++) arr.push(i)
  return arr
})
</script>
