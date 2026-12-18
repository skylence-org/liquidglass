// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  app: {
    head: {
      // Runs in the head, before first paint: puts the kept theme (the toggle stores it) on <html data-theme>.
      script: [
        {
          innerHTML: `try{var t=localStorage.getItem('liquidglass-theme');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t}catch(e){}`,
          tagPosition: 'head',
        },
      ],
    },
  },
  // The material of the glass: it styles the server-rendered markup, before the glass draws.
  css: ['@skylence-ai/liquidglass-vue/glass.css', '~/assets/main.css'],
})
