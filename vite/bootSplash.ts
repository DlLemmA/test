// ============================================
// Boot splash — injected into index.html by Vite.
// It paints before the module bundle is parsed and is replaced when Vue mounts.
// Keeping it here (instead of index.html) keeps the shell template small and
// lets the splash be changed without touching the document structure.
// ============================================

import type { Plugin } from "vite";

const SPLASH_MARKUP = `
      <div class="boot-splash" role="status" aria-live="polite">
        <div class="boot-splash__card">
          <span class="boot-splash__mark" aria-hidden="true">
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.8"
              stroke-linecap="round"
              stroke-linejoin="round"
            >
              <path d="M3 7.5 12 3l9 4.5v9L12 21l-9-4.5z" />
              <path d="m3 7.5 9 4.5 9-4.5M12 12v9" />
              <path d="M7.5 5.25 16.5 9.75" />
            </svg>
          </span>
          <p class="boot-splash__title">Pindoчет</p>
          <p class="boot-splash__note">Загружаем приложение…</p>
        </div>
      </div>`;

const SPLASH_STYLES = `
      /* First paint before the app bundle parses; replaced when Vue mounts. */
      html,
      body {
        margin: 0;
        background: #f7f4ed;
        color: #626a78;
        font-family: system-ui, -apple-system, "Segoe UI", sans-serif;
      }
      .boot-splash {
        display: grid;
        min-height: 100dvh;
        place-items: center;
        padding: 24px;
      }
      .boot-splash__card {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 10px;
        text-align: center;
      }
      .boot-splash__mark {
        display: grid;
        width: 40px;
        height: 40px;
        place-items: center;
        border: 1px solid #f3ccdc;
        border-radius: 10px;
        background: #fff4f8;
        color: #d81b60;
      }
      .boot-splash__title {
        margin: 0;
        color: #20242c;
        font-size: 20px;
        font-weight: 700;
        letter-spacing: -0.03em;
      }
      .boot-splash__note {
        margin: 0;
        font-size: 13px;
        animation: boot-splash-pulse 1.4s ease-in-out infinite;
      }
      @keyframes boot-splash-pulse {
        50% {
          opacity: 0.45;
        }
      }
      @media (prefers-reduced-motion: reduce) {
        .boot-splash__note {
          animation: none;
        }
      }`;

/** Injects the static splash into #app and its styles into the document head. */
export function bootSplash(): Plugin {
  return {
    name: "pinduoduo:boot-splash",
    transformIndexHtml: {
      order: "pre",
      handler(html) {
        return {
          html: html.replace('<div id="app"></div>', `<div id="app">${SPLASH_MARKUP}\n    </div>`),
          tags: [
            {
              tag: "style",
              attrs: { "data-boot-splash": "" },
              children: SPLASH_STYLES,
              injectTo: "head",
            },
          ],
        };
      },
    },
  };
}
