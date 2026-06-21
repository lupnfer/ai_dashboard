<template>
  <div class="card" @click="$emit('open', item)">
    <h4>{{ item.name }}</h4>
    <p v-if="item.description">{{ item.description }}</p>
    <span class="badge" v-if="item.category">{{ item.category }}</span>
    <a v-if="item.repo_url" :href="item.repo_url" target="_blank" @click.stop>来源</a>
    <div v-if="authed" class="actions" @click.stop>
      <select v-if="market === 'specs' || market === 'tools'" @change="$emit('categorize', { id: item.id, category: ($event.target as HTMLSelectElement).value })">
        <option value="">归类...</option>
        <option v-for="c in categories" :key="c.name" :selected="c.name === item.category">{{ c.name }}</option>
      </select>
      <button @click="$emit('delete', item.id)">删除</button>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { Item } from '../api/markets'
defineProps<{ item: Item; market: string; authed: boolean; categories: { name: string }[] }>()
defineEmits<{ (e: 'open', item: Item): void; (e: 'categorize', p: { id: number; category: string }): void; (e: 'delete', id: number): void }>()
</script>
