import { defineConfig } from 'vite';
import { resolve } from 'path';

const PORTAL_SDK_SCRIPTS = {
  playgama: '<script src="https://bridge.playgama.com/v2/stable/playgama-bridge.js"></script>',
  poki: '<script src="https://game-cdn.poki.com/scripts/v2/poki-sdk.js"></script>',
  crazygames: '<script src="https://sdk.crazygames.com/crazygames-sdk-v3.js"></script>',
  itch: '',
  gamemonetize: ''
};

function portalHtmlPlugin(platform) {
  return {
    name: 'wildpark-portal-html',
    transformIndexHtml(html) {
      if (platform === 'web') return html;
      let out = html;
      // 1. Remove unnecessary outbound/SEO/secondary links & external Google Fonts preconnects inside portal builds
      out = out.replace(/<link[^>]+rel="(?:canonical|preconnect)"[^>]*>\s*/gi, '');
      out = out.replace(/<link[^>]+href="https:\/\/fonts\.googleapis\.com[^"]*"[^>]*>\s*/gi, '');
      out = out.replace(/<script\s+type="application\/ld\+json">[\s\S]*?<\/script>\s*/gi, '');
      out = out.replace(/<div class="creator-inline">[\s\S]*?<\/div>\s*/gi, '');
      out = out.replace(/<span>\s*<a href="\.\/about\.html" class="credit-link">[\s\S]*?<\/a>\s*<\/span>\s*/gi, '');
      out = out.replace(/<noscript>[\s\S]*?<\/noscript>\s*/gi, '');
      // 2. Strip social/SEO og/twitter meta references to external Vercel URLs
      out = out.replace(/<meta[^>]+property="og:(?:url|image)"[^>]*>\s*/gi, '');
      out = out.replace(/<meta[^>]+name="twitter:image"[^>]*>\s*/gi, '');
      // 3. Keep GameMonetize SDK only in 'web' and 'gamemonetize' builds (never inside Playgama / Poki / CrazyGames / itch)
      if (platform !== 'gamemonetize') {
        out = out.replace(/<!--\s*GameMonetize\.com HTML5 SDK\s*-->\s*<script[^>]*>[\s\S]*?<\/script>\s*/gi, '');
      }
      // 4. Inject official portal SDK script FIRST in <head> for Playgama (required startup order!),
      //    or right before </head> for other portals.
      const sdkTag = PORTAL_SDK_SCRIPTS[platform] || '';
      if (sdkTag) {
        if (platform === 'playgama') {
          out = out.replace(/<head>/i, `<head>\n  ${sdkTag}`);
        } else {
          out = out.replace('</head>', `  ${sdkTag}\n</head>`);
        }
      }
      return out;
    }
  };
}

export default defineConfig(() => {
  const raw = process.env.VITE_PLATFORM || 'web';
  const platform = ['playgama', 'poki', 'crazygames', 'itch', 'gamemonetize'].includes(raw) ? raw : 'web';
  const isPortal = platform !== 'web';

  return {
    base: './',
    define: {
      'import.meta.env.VITE_PLATFORM': JSON.stringify(platform)
    },
    plugins: [portalHtmlPlugin(platform)],
    server: {
      port: 5173,
      open: false
    },
    build: {
      outDir: isPortal ? `dist-portal/${platform}` : 'dist',
      emptyOutDir: true,
      target: isPortal ? 'es2020' : 'esnext',
      chunkSizeWarningLimit: 2000,
      rollupOptions: {
        input: isPortal
          ? { main: resolve(__dirname, 'index.html') }
          : {
              main: resolve(__dirname, 'index.html'),
              about: resolve(__dirname, 'about.html'),
              projects: resolve(__dirname, 'projects.html')
            }
      }
    }
  };
});
