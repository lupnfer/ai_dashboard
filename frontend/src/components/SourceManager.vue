<template>
  <div class="source-mgr">
    <h3>来源管理</h3>
    <form @submit.prevent="onAdd">
      <input v-model="repoUrl" placeholder="GitHub 仓库地址" />
      <input v-model="rootFolder" placeholder="根文件夹（如 skills）" />
      <button type="submit">添加</button>
    </form>
    <ul>
      <li v-for="s in sources" :key="s.id">
        {{ s.repo_url }} / {{ s.root_folder }}
        <button @click="$emit('scan', s.id)">扫描</button>
        <button @click="$emit('remove', s.id)">删除</button>
      </li>
    </ul>
    <p v-if="lastScan">新增 {{ lastScan.added }}，更新 {{ lastScan.updated }}，跳过 {{ lastScan.skipped }}，错误 {{ lastScan.errors.length }}</p>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import type { Source } from '../api/markets'
defineProps<{ sources: Source[]; lastScan: { added: number; updated: number; skipped: number; errors: unknown[] } | null }>()
const emit = defineEmits<{ (e: 'add', repo: string, folder: string): void; (e: 'scan', id: number): void; (e: 'remove', id: number): void }>()
const repoUrl = ref(''), rootFolder = ref('')
function onAdd() { emit('add', repoUrl.value, rootFolder.value); repoUrl.value = ''; rootFolder.value = '' }
</script>
