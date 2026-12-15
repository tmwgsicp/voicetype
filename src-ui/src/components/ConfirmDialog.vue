<!--
  Copyright (C) 2026 VoiceType Contributors
  Licensed under AGPL-3.0
-->
<template>
  <UModal :title="title" :description="message" :close="false" :dismissible="true" @update:open="(o: boolean) => !o && emit('close', false)">
    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton color="neutral" variant="outline" label="取消" @click="emit('close', false)" />
        <UButton :color="danger ? 'error' : 'primary'" :label="confirmText" autofocus @click="emit('close', true)" />
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
withDefaults(defineProps<{ title: string; message?: string; confirmText?: string; danger?: boolean }>(), {
  confirmText: '确定',
  danger: false,
})
const emit = defineEmits<{ close: [ok: boolean] }>()
</script>
