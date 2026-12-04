import { ref } from 'vue'
import type { Ref } from 'vue'

/** 极简的异步数据包装：loading / error / 手动重跑 */
export function useAsyncData<T>(loader: () => Promise<T>, initial: T): {
  data: Ref<T>
  loading: Ref<boolean>
  error: Ref<string>
  run: () => Promise<void>
} {
  const data = ref(initial) as Ref<T>
  const loading = ref(true)
  const error = ref('')

  async function run(): Promise<void> {
    loading.value = true
    error.value = ''
    try {
      data.value = await loader()
    }
    catch (e) {
      error.value = e instanceof Error ? e.message : '加载失败'
    }
    finally {
      loading.value = false
    }
  }

  return { data, loading, error, run }
}
