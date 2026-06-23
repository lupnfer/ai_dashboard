<template>
  <div class="search">
    <input :value="modelValue" @input="$emit('update:modelValue', ($event.target as HTMLInputElement).value)" placeholder="搜索..." />
  </div>
</template>
<script setup lang="ts">
defineProps<{ modelValue: string }>()
defineEmits<{ (e: 'update:modelValue', v: string): void }>()
</script>
