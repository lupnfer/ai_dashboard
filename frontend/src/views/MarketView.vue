<template>
  <div class="market">
    <div v-if="store.error" class="error-banner">
      <span>{{ store.error }}</span>
      <button @click="store.error = null">关闭</button>
    </div>
    <div class="main">
      <aside>
        <CategoryFilter :categories="store.categories" :active="store.activeCategory" @select="store.setCategory" />
        <button v-if="auth.isAuthed()" @click="showAdmin = !showAdmin" style="margin-top:12px;width:100%;">+管理</button>
      </aside>
      <section>
        <SearchBar v-model="query" @update:modelValue="store.setQuery(query)" />
        <ItemGrid :items="store.items" :market="market" :authed="auth.isAuthed()" :categories="store.categories" :loading="store.loading" @open="onOpen" @categorize="onCategorize" @delete="store.remove" />
        <Pagination :page="store.page" :total="store.total" :pageSize="store.pageSize" @set="store.setPage" />
      </section>
    </div>
    <div v-if="showAdmin && auth.isAuthed()" class="admin-panel">
      <SourceManager v-if="market !== 'tools'" :sources="store.sources" :lastScan="store.lastScan" :scanning="store.scanning" @add="store.addSource" @scan="store.scan" @remove="store.removeSource" />
      <CategoryEditor :categories="store.categories" @add="store.addCategory" @update="store.updateCategory" @remove="store.removeCategory" />
      <UploadToolDialog v-if="market === 'tools'" :categories="store.categories" @upload="store.uploadTool" />
    </div>
    <ItemDetail v-if="selected" :item="selected" :market="market" @close="selected = null" />
  </div>
</template>

<script setup lang="ts">
import { ref, watch, computed } from 'vue'
import { useRoute } from 'vue-router'
import { createMarketStore } from '../stores/market'
import { useAuthStore } from '../stores/auth'
import CategoryFilter from '../components/CategoryFilter.vue'
import SearchBar from '../components/SearchBar.vue'
import ItemGrid from '../components/ItemGrid.vue'
import Pagination from '../components/Pagination.vue'
import SourceManager from '../components/SourceManager.vue'
import CategoryEditor from '../components/CategoryEditor.vue'
import UploadToolDialog from '../components/UploadToolDialog.vue'
import ItemDetail from './ItemDetail.vue'
import type { Item } from '../api/markets'

const route = useRoute()
const market = computed(() => route.params.market as string)
const store = createMarketStore(market.value)()
const auth = useAuthStore()
const query = ref('')
const showAdmin = ref(false)
const selected = ref<Item | null>(null)

watch(market, () => store.load(), { immediate: true })
function onOpen(item: Item) { selected.value = item }
async function onCategorize(p: { id: number; category: string }) { await store.categorize(p.id, p.category) }
</script>
