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
        <span>{{ s.repo_url }} / {{ s.root_folder }}</span>
        <span>
          <button @click="$emit('scan', s.id)">扫描</button>
          <button @click="$emit('remove', s.id)">删除</button>
        </span>
      </li>
    </ul>
    <p v-if="lastScan">扫描 {{ lastScan.scanned }} · 新增 {{ lastScan.added }} · 更新 {{ lastScan.updated }} · 跳过 {{ lastScan.skipped }} · 错误 {{ lastScan.errors.length }}</p>
    <p v-if="lastScan?.rateLimited" style="color:var(--error);font-size:11px;margin-top:4px;">⚠ GitHub API 限流，部分文件未扫描。配置 GitHub token 可提高限额，稍后重试可继续。</p>
    <details v-if="lastScan && lastScan.errors.length" style="margin-top:8px;">
      <summary style="font-size:11px;cursor:pointer;">错误详情</summary>
      <ul style="margin-top:4px;">
        <li v-for="(e, i) in lastScan.errors" :key="i" style="font-size:10px;color:var(--ink-soft);">
          <code>{{ e.path }}</code> — {{ e.reason }}
        </li>
      </ul>
    </details>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import type { Source } from '../api/markets'
defineProps<{ sources: Source[]; lastScan: { scanned: number; added: number; updated: number; skipped: number; errors: { path: string; reason: string }[]; rateLimited?: boolean } | null }>()
const emit = defineEmits<{ (e: 'add', repo: string, folder: string): void; (e: 'scan', id: number): void; (e: 'remove', id: number): void }>()
const repoUrl = ref(''), rootFolder = ref('')
function onAdd() { emit('add', repoUrl.value, rootFolder.value); repoUrl.value = ''; rootFolder.value = '' }
</script>
