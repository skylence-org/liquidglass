<template>
  <h1>Switch</h1>
  <p class="lede">GlassSwitch in three sizes, controlled and not, over a flat colour.</p>
  <div class="panel">
    <label>
      <GlassSwitch v-model:checked="notifications" aria-label="Notifications" />
      Notifications are {{ notifications ? 'on' : 'off' }}
    </label>
    <label>
      <GlassSwitch size="sm" default-checked aria-label="Small" />
      Small
    </label>
    <label>
      <GlassSwitch size="lg" color="#34c759" aria-label="Large and green" />
      Large and green
    </label>
  </div>
</template>

<script setup lang="ts">
import { GlassSwitch } from '@skylence-ai/liquidglass-vue'

useHead({ title: 'Switch · liquidglass' })
const notifications = ref(true)
</script>
