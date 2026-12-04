import { reactive } from 'vue'

interface ToastItem {
  id: number
  text: string
  kind: 'info' | 'warn'
}

export const toasts = reactive<ToastItem[]>([])

let seq = 0

export function toast(text: string, kind: 'info' | 'warn' = 'info'): void {
  const id = ++seq
  const duplicate = toasts.findIndex(item => item.text === text)
  if (duplicate >= 0)
    toasts.splice(duplicate, 1)
  toasts.push({ id, text, kind })
  if (toasts.length > 2)
    toasts.shift()
  setTimeout(() => {
    const i = toasts.findIndex(t => t.id === id)
    if (i >= 0)
      toasts.splice(i, 1)
  }, 2600)
}
