# Teenie Geenie

3D shirt customizer built with React, Vite, and Three.js.

## Setup

```bash
npm install
cp .env.example .env
```

Add your RapidAPI key to `.env`:

```bash
VITE_RAPIDAPI_KEY=your_rapidapi_key
```

Subscribe to [Text to Image](https://rapidapi.com/haxednet/api/text-to-image7) on RapidAPI, then start the app:

```bash
npm run dev
```

## AI image generation

The customizer sends the prompt to RapidAPI Text to Image `generateV2`:

- Method: `GET`
- Host: `text-to-image7.p.rapidapi.com`
- Path: `/`
- Query: `prompt`, `batch_size=1`, optional `negative_prompt`
- Headers: `x-rapidapi-key`, `x-rapidapi-host`

The key is read from `VITE_RAPIDAPI_KEY`. Do not commit a real key.

For production builds, set `VITE_RAPIDAPI_KEY` in the host environment before `npm run build`.
