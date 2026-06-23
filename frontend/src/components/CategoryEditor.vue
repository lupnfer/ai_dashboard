<template>
  <div class="cat-editor">
    <h3>类别管理</h3>
    <form @submit.prevent="onAdd">
      <input v-model="newName" placeholder="中文名（如 作业类）" />
      <input v-model="newKey" placeholder="英文 key（如 work，可选）" />
      <button>添加</button>
    </form>
    <ul>
      <li v-for="c in categories" :key="c.id">
        <span class="cat-label">
          <span class="cat-name">{{ c.name }}</span>
          <span v-if="c.key" class="cat-key">/{{ c.key }}</span>
        </span>
        <span class="cat-actions">
          <button @click="startEdit(c)">编辑</button>
          <button class="danger" @click="onRemove(c)">删除</button>
        </span>
      </li>
    </ul>
    <div v-if="edit" class="cat-edit-form" @click.self="cancelEdit">
      <div class="cat-edit-card">
        <h4>编辑类别</h4>
        <form @submit.prevent="saveEdit">
          <input v-model="edit.name" placeholder="中文名" />
          <input v-model="edit.key" placeholder="英文 key（可清空）" />
          <button type="submit">保存</button>
          <button type="button" @click="cancelEdit">取消</button>
        </form>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import type { Category } from '../api/markets'
const props = defineProps<{ categories: Category[] }>()
const emit = defineEmits<{
  (e: 'add', name: string, key?: string): void
  (e: 'update', id: number, patch: { name?: string; key?: string | null }): void
  (e: 'remove', id: number): void
}>()
const newName = ref(''), newKey = ref('')
function onAdd() {
  if (!newName.value) return
  emit('add', newName.value, newKey.value || undefined)
  newName.value = ''; newKey.value = ''
}

function onRemove(c: Category) {
  if (confirm(`确认删除类别「${c.name}」？使用该类别的项目将变为未分类。`)) {
    emit('remove', c.id)
  }
}

interface EditState { id: number; name: string; key: string }
const edit = ref<EditState | null>(null)
function startEdit(c: Category) {
  edit.value = { id: c.id, name: c.name, key: c.key ?? '' }
}
function cancelEdit() { edit.value = null }
function saveEdit() {
  if (!edit.value) return
  const original = props.categories.find((c) => c.id === edit.value!.id)
  if (!original) { cancelEdit(); return }
  const patch: { name?: string; key?: string | null } = {}
  if (edit.value.name !== original.name) patch.name = edit.value.name
  const newKeyVal = edit.value.key || null
  if (newKeyVal !== original.key) patch.key = newKeyVal
  if (Object.keys(patch).length > 0) {
    emit('update', edit.value.id, patch)
  }
  cancelEdit()
}
</script>

<style scoped>
.cat-label { display: flex; gap: 4px; align-items: baseline; }
.cat-name { font-family: var(--font-serif); }
.cat-key { font-size: 10px; color: var(--ink-faint); font-family: var(--font-mono); }
.cat-actions { display: flex; gap: 4px; }
.cat-actions button { padding: 2px 6px; font-size: 10px; }
.cat-actions button.danger { border-color: var(--error); color: var(--error); }
.cat-edit-form {
  position: fixed; inset: 0; background: rgba(0,0,0,0.3);
  display: flex; justify-content: center; align-items: center; z-index: 100;
}
.cat-edit-card {
  background: var(--surface); border: 1px solid var(--line); padding: 24px; width: 320px;
}
.cat-edit-card h4 { margin-bottom: 12px; }
.cat-edit-card form { display: flex; flex-direction: column; gap: 8px; }
</style>
