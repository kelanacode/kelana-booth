import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { kelanaSplash } from '../../packages/ui/splash/plugin.mjs';

export default defineConfig({ plugins: [react(), kelanaSplash({ label: 'Kasir Kelana', guest: ['^/(po|pesanan)(/|$)', 'Pesan sesi foto'], slow: 'Masih memuat. Cek koneksi internet.' })] });
