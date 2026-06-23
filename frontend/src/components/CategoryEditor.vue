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
        </span>
      </li>
    </ul>
    <div v-if="editing" class="cat-edit-form" @click.self="cancelEdit">
      <div class="cat-edit-card">
        <h4>编辑类别</h4>
        <form @submit.prevent="saveEdit">
          <input v-model="editName" placeholder="中文名" />
          <input v-model="editKey" placeholder="英文 key（可清空）" />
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
defineProps<{ categories: Category[] }>()
const emit = defineEmits<{ (e: 'add', name: string, key?: string): void; (e: 'update', id: number, patch: { name?: string; key?: string | null }): void }>()
const newName = ref(''), newKey = ref('')
function onAdd() {
  if (!newName.value) return
  emit('add', newName.value, newKey.value || undefined)
  newName.value = ''; newKey.value = ''
}

const editing = ref<Category | null>(null)
const editName = ref(''), editKey = ref('')
function startEdit(c: Category) {
  editing.value = c
  editName.value = c.name
  editKey.value = c.key ?? ''
}
function cancelEdit() { editing.value = null }
function saveEdit() {
  if (!editing.value) return
  const patch: { name?: string; key?: string | null } = {}
  if (editName.value !== editing.value.name) patch.name = editName.value
  const newKeyVal = editKey.value || null
  if (newKeyVal !== editing.value.key) patch.key = newKeyVal
  if (Object.keys(patch).length > 0) {
    emit('update', editing.value.id, patch)
  }
  cancelEdit()
}
</script>

<style scoped>
.cat-label { display: flex; gap: 4px; align-items: baseline; }
.cat-name { font-family: var(--font-serif); }
.cat-key { font-size: 10px; color: var(--ink-faint); font-family: var(--font-mono); }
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
