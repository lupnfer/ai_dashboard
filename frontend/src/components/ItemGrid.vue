<template>
  <div class="grid">
    <ItemCard v-for="item in items" :key="item.id" :item="item" :market="market" :authed="authed" :categories="categories" @open="$emit('open', item)" @categorize="$emit('categorize', $event)" @delete="$emit('delete', item.id)" />
  </div>
</template>

<script setup lang="ts">
import type { Item } from '../api/markets'
import ItemCard from './ItemCard.vue'
defineProps<{ items: Item[]; market: string; authed: boolean; categories: { name: string }[] }>()
defineEmits<{ (e: 'open', item: Item): void; (e: 'categorize', p: { id: number; category: string }): void; (e: 'delete', id: number): void }>()
</script>
