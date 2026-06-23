<template>
  <div class="drawer" @click.self="$emit('close')">
    <div class="content">
      <button class="close" @click="$emit('close')">关闭</button>
      <h2>{{ item.name }}</h2>
      <p v-if="item.description" class="desc">{{ item.description }}</p>
      <div class="kv">
        <div><span class="k">类别</span><span>{{ item.category || '未分类' }}</span></div>
        <div><span class="k">来源</span><span>{{ sourceLabel }}</span></div>
        <div v-if="item.file_path"><span class="k">路径</span><span>{{ item.file_path }}</span></div>
        <div v-if="item.scanned_at"><span class="k">扫描于</span><span>{{ item.scanned_at }}</span></div>
        <div v-if="item.metadata?.version"><span class="k">版本</span><span>{{ item.metadata.version }}</span></div>
        <div v-if="item.metadata?.platform"><span class="k">平台</span><span>{{ item.metadata.platform }}</span></div>
      </div>
      <div v-if="item.metadata && Object.keys(item.metadata).length > 0" class="meta-block">元数据</div>
      <pre v-if="item.metadata && Object.keys(item.metadata).length > 0">{{ JSON.stringify(item.metadata, null, 2) }}</pre>
      <div class="links">
        <a v-if="item.repo_url" :href="item.repo_url" target="_blank">源码仓库 ↗</a>
        <a v-if="item.storage_path" :href="`/api/markets/${market}/items/${item.id}/download`">下载二进制 ↓</a>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { Item } from '../api/markets'
const props = defineProps<{ item: Item; market: string }>()
defineEmits<{ (e: 'close'): void }>()
const sourceLabel = computed(() => props.item.storage_path ? '上传' : (props.item.repo_url ? 'github' : '—'))
</script>
