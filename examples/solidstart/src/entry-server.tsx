// @refresh reload
import { createHandler, StartServer } from '@solidjs/start/server'

// Runs in the head, before first paint: puts the kept theme (the toggle stores it) on <html data-theme>.
const restoreTheme = `try{var t=localStorage.getItem('liquidglass-theme');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t}catch(e){}`

export default createHandler(() => (
  <StartServer
    document={({ assets, children, scripts }) => (
      <html lang="en">
        <head>
          <meta charset="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1" />
          <link rel="icon" href="data:," />
          <script innerHTML={restoreTheme} />
          {assets}
        </head>
        <body>
          <div id="app">{children}</div>
          {scripts}
        </body>
      </html>
    )}
  />
))
