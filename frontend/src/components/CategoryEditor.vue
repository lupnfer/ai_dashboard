<template>
  <div class="cat-editor">
    <h3>类别管理</h3>
    <form @submit.prevent="onAdd"><input v-model="name" placeholder="新类别名" /><button>添加</button></form>
    <ul><li v-for="c in categories" :key="c.id"><span>{{ c.name }}</span></li></ul>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import type { Category } from '../api/markets'
defineProps<{ categories: Category[] }>()
const emit = defineEmits<{ (e: 'add', name: string): void }>()
const name = ref('')
function onAdd() { emit('add', name.value); name.value = '' }
</script>
