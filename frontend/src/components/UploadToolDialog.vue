<template>
  <div class="upload">
    <h3>上传工具</h3>
    <form @submit.prevent="onSubmit">
      <input v-model="name" placeholder="工具名" />
      <input v-model="version" placeholder="版本" />
      <input v-model="platform" placeholder="平台（linux/darwin/windows）" />
      <select v-model="category">
        <option value="">选择类别...</option>
        <option v-for="c in categories" :key="c.id" :value="c.name">{{ c.name }}</option>
      </select>
      <input v-model="sourceRepoUrl" placeholder="源码仓库地址" />
      <input type="file" @change="onFile" />
      <button type="submit">上传</button>
    </form>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import type { Category } from '../api/markets'
defineProps<{ categories: Category[] }>()
const emit = defineEmits<{ (e: 'upload', form: FormData): void }>()
const name = ref(''), version = ref(''), platform = ref(''), sourceRepoUrl = ref(''), category = ref('')
let file: File | null = null
function onFile(e: Event) { file = (e.target as HTMLInputElement).files?.[0] ?? null }
function onSubmit() {
  if (!file) return
  const form = new FormData()
  form.append('file', file)
  form.append('name', name.value)
  form.append('version', version.value)
  form.append('platform', platform.value)
  if (category.value) form.append('category', category.value)
  form.append('source_repo_url', sourceRepoUrl.value)
  emit('upload', form)
}
</script>
