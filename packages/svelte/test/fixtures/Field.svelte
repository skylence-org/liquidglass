<script lang="ts">
  import { GlassInput, GlassInputError, type GlassInputErrorProps, type GlassInputProps } from '../../src/index.ts'

  let {
    input = {},
    error = {},
    message = 'Enter your email.',
  }: { input?: GlassInputProps; error?: Omit<GlassInputErrorProps, 'children'>; message?: string } = $props()
</script>

<form><GlassInput {...input} /><GlassInputError {...error}>{message}</GlassInputError></form>
