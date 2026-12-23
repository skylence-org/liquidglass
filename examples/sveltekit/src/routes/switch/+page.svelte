<script lang="ts">
  import { GlassSwitch } from '@skylence-ai/liquidglass-svelte'

  let notifications = $state(true)
</script>

<svelte:head><title>Switch · liquidglass</title></svelte:head>

<h1>Switch</h1>
<p class="lede">GlassSwitch in three sizes, controlled and not, over a flat colour.</p>
<div class="panel">
  <label>
    <GlassSwitch bind:checked={notifications} aria-label="Notifications" />
    Notifications are {notifications ? 'on' : 'off'}
  </label>
  <label>
    <GlassSwitch size="sm" defaultChecked aria-label="Small" />
    Small
  </label>
  <label>
    <GlassSwitch size="lg" color="#34c759" aria-label="Large and green" />
    Large and green
  </label>
</div>
