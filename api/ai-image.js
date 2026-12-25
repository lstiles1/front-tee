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

export default async function handler(req, res) {
  const imageUrl = req.query.url

  if (!isAllowedImageUrl(imageUrl)) {
    res.status(400).send('Invalid image URL')
    return
  }

  try {
    const upstream = await fetch(imageUrl, { redirect: 'follow' })
    if (!upstream.ok) {
      res.status(upstream.status).send(`Failed to fetch generated image (${upstream.status})`)
      return
    }

    const finalHost = new URL(upstream.url).hostname
    if (!ALLOWED_IMAGE_HOSTS.has(finalHost)) {
      res.status(400).send('Image redirected to a disallowed host')
      return
    }

    const contentType = upstream.headers.get('content-type')
    const buffer = Buffer.from(await upstream.arrayBuffer())

    res.setHeader('Content-Type', contentType?.includes('image/') ? contentType : 'image/png')
    res.setHeader('Cache-Control', 'no-store')
    res.status(200).send(buffer)
  } catch {
    res.status(502).send('Failed to fetch generated image')
  }
}
