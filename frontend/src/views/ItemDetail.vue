<template>
  <div class="drawer" @click.self="$emit('close')">
    <div class="content">
      <button @click="$emit('close')">关闭</button>
      <h2>{{ item.name }}</h2>
      <p v-if="item.description">{{ item.description }}</p>
      <p>类别: {{ item.category || '未分类' }}</p>
      <pre v-if="item.metadata">{{ item.metadata }}</pre>
      <a v-if="item.repo_url" :href="item.repo_url" target="_blank">源码仓库</a>
      <a v-if="item.storage_path" :href="`/api/markets/${market}/items/${item.id}/download`">下载二进制</a>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { Item } from '../api/markets'
defineProps<{ item: Item; market: string }>()
defineEmits<{ (e: 'close'): void }>()
</script>
