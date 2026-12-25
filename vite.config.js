import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const ALLOWED_IMAGE_HOSTS = new Set([
  'prlabsapi.com',
  'storage-prlabs.s3.eu-north-1.amazonaws.com',
  'generated.aiartlab.app',
])

const isAllowedImageUrl = (imageUrl) => {
  try {
    const parsed = new URL(imageUrl)
    return parsed.protocol === 'https:' && ALLOWED_IMAGE_HOSTS.has(parsed.hostname)
  } catch {
    return false
  }
}

const proxyGeneratedImage = async (req, res, next) => {
  if (!req.url?.startsWith('/ai-image-proxy')) {
    next()
    return
  }

  try {
    const requestUrl = new URL(req.url, 'http://localhost')
    const imageUrl = requestUrl.searchParams.get('url')

    if (!isAllowedImageUrl(imageUrl)) {
      res.statusCode = 400
      res.end('Invalid image URL')
      return
    }

    const upstream = await fetch(imageUrl, { redirect: 'follow' })
    if (!upstream.ok) {
      res.statusCode = upstream.status
      res.end(`Failed to fetch generated image (${upstream.status})`)
      return
    }

    const finalHost = new URL(upstream.url).hostname
    if (!ALLOWED_IMAGE_HOSTS.has(finalHost)) {
      res.statusCode = 400
      res.end('Image redirected to a disallowed host')
      return
    }

    const contentType = upstream.headers.get('content-type')
    const buffer = Buffer.from(await upstream.arrayBuffer())

    res.statusCode = 200
    res.setHeader('Content-Type', contentType?.includes('image/') ? contentType : 'image/png')
    res.setHeader('Cache-Control', 'no-store')
    res.end(buffer)
  } catch (error) {
    res.statusCode = 502
    res.end(error.message || 'Failed to proxy generated image')
  }
}

const aiImageProxyPlugin = () => ({
  name: 'ai-image-proxy',
  configureServer(server) {
    server.middlewares.use(proxyGeneratedImage)
  },
  configurePreviewServer(server) {
    server.middlewares.use(proxyGeneratedImage)
  },
})

export default defineConfig({
  plugins: [react(), aiImageProxyPlugin()],
})
