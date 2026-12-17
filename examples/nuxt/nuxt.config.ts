// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  // The material of the glass: it styles the server-rendered markup, before the glass draws.
  css: ['@skylence-ai/liquidglass-vue/glass.css', '~/assets/main.css'],
})
