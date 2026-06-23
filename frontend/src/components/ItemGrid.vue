<template>
  <div v-if="loading" class="grid">
    <div v-for="i in 6" :key="i" class="card skeleton">&nbsp;</div>
  </div>
  <div v-else-if="items.length === 0" class="empty">暂无项目</div>
  <div v-else class="grid">
    <ItemCard v-for="item in items" :key="item.id" :item="item" :market="market" :authed="authed" :categories="categories" @open="$emit('open', item)" @categorize="$emit('categorize', $event)" @delete="$emit('delete', item.id)" />
  </div>
</template>

<script setup lang="ts">
import type { Item } from '../api/markets'
import ItemCard from './ItemCard.vue'
defineProps<{ items: Item[]; market: string; authed: boolean; categories: { name: string }[]; loading: boolean }>()
defineEmits<{ (e: 'open', item: Item): void; (e: 'categorize', p: { id: number; category: string }): void; (e: 'delete', id: number): void }>()
</script>
