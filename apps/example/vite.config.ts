import { fileURLToPath } from 'node:url';
import { mockApi, serveModule } from '@dashboard/mock';
import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vite';

const kitOptions = {
  preprocess: vitePreprocess(),
  adapter: adapter({ pages: 'dist/app', assets: 'dist/app', fallback: 'index.html', strict: true }),
  compilerOptions: {
    runes: ({ filename }: { filename: string }) =>
      filename.split(/[/\\]/).includes('node_modules') ? undefined : true
  }
};

export default defineConfig({
  plugins: [
    mockApi(),
    serveModule({ dir: fileURLToPath(new URL('./dist/module', import.meta.url)) }),
    sveltekit(kitOptions)
  ],
  envPrefix: ['VITE_', 'PUBLIC_'],
  server: { port: 5174, strictPort: true },
  preview: { port: 4174, strictPort: true }
});
