import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    // Tăng khả năng cache dài hạn trên Cloudflare CDN / trình duyệt bằng cách tách các thư viện lõi thành chunk ổn định
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'vendor-react',
              test: /[\\/]node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/,
              priority: 40,
            },
            {
              name: 'vendor-supabase',
              test: /[\\/]node_modules[\\/]@supabase[\\/]/,
              priority: 35,
            },
            {
              name: 'vendor-katex',
              test: /[\\/]node_modules[\\/]katex[\\/]/,
              priority: 30,
            },
            {
              name: 'vendor-icons',
              test: /[\\/]node_modules[\\/]lucide-react[\\/]/,
              priority: 25,
            },
            {
              name: 'vendor-pdf',
              test: /[\\/]node_modules[\\/](pdfjs-dist|@react-pdf-viewer)[\\/]/,
              priority: 20,
            },
            {
              name: 'vendor-editor',
              test: /[\\/]node_modules[\\/](@blocknote|@mantine|@tiptap|prosemirror|mammoth|prismjs)[\\/]/,
              priority: 15,
            },
          ],
        },
      },
    },
  },
})
