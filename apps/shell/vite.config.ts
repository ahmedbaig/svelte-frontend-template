import { mockApi } from '@dashboard/mock';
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
  plugins: [mockApi(), sveltekit(kitOptions)],
  envPrefix: ['VITE_', 'PUBLIC_'],
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true }
});
