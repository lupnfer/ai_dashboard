<template>
  <div class="card" @click="$emit('open', item)">
    <h4>{{ item.name }}</h4>
    <div class="actions" v-if="authed" @click.stop>
      <select v-if="market === 'specs' || market === 'tools'" @change="$emit('categorize', { id: item.id, category: ($event.target as HTMLSelectElement).value })">
        <option value="">归类...</option>
        <option v-for="c in categories" :key="c.name" :selected="c.name === item.category">{{ c.name }}</option>
      </select>
      <button @click="$emit('delete', item.id)">删除</button>
    </div>
    <div class="meta">{{ item.category || '未分类' }}</div>
  </div>
</template>

<script setup lang="ts">
import type { Item } from '../api/markets'
defineProps<{ item: Item; market: string; authed: boolean; categories: { name: string }[] }>()
defineEmits<{ (e: 'open', item: Item): void; (e: 'categorize', p: { id: number; category: string }): void; (e: 'delete', id: number): void }>()
</script>
