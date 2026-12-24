import config from "./config";

const DEFAULT_NEGATIVE_PROMPT =
  "ugly, duplicate, morbid, mutilated, extra fingers, mutated hands, poorly drawn hands, deformed, blurry, bad anatomy";

const getRapidApiKey = () => {
  const key = import.meta.env.VITE_RAPIDAPI_KEY;
  return typeof key === "string" ? key.trim() : "";
};

const readErrorMessage = async (response) => {
  let details = "";
  try {
    details = await response.text();
  } catch {
    details = "";
  }

  if (response.status === 401 || response.status === 403) {
    return "Image generation is not authorized. Check that VITE_RAPIDAPI_KEY is set and subscribed to the Text to Image API.";
  }
  if (response.status === 429) {
    return "Too many requests. Please wait a moment and try again.";
  }
  if (response.status === 400) {
    return "Invalid request. Please check your prompt and try again.";
  }
  if (response.status === 500 || response.status === 503) {
    return "The AI service is currently unavailable. Please try again in a moment.";
  }

  if (details) {
    try {
      const parsed = JSON.parse(details);
      if (parsed?.message) {
        return parsed.message;
      }
    } catch {
      // Fall through to the generic message.
    }
  }

  return "Failed to generate image. Please try again.";
};

const extractImageUrl = (payload) => {
  if (!payload) return null;

  if (typeof payload === "string") {
    const trimmed = payload.trim();
    if (trimmed.startsWith("http://") || trimmed.startsWith("https://") || trimmed.startsWith("data:image")) {
      return trimmed;
    }
    return null;
  }

  if (Array.isArray(payload)) {
    for (const item of payload) {
      const found = extractImageUrl(item);
      if (found) return found;
    }
    return null;
  }

  if (typeof payload === "object") {
    const candidates = [
      payload.data,
      payload.url,
      payload.image,
      payload.image_url,
      payload.imageUrl,
      payload.result,
      payload.photo,
    ];
    for (const candidate of candidates) {
      const found = extractImageUrl(candidate);
      if (found) return found;
    }
  }

  return null;
};

const blobToDataUrl = (blob) =>
  new Promise((resolve, reject) => {
    const fileReader = new FileReader();
    fileReader.onloadend = () => resolve(fileReader.result);
    fileReader.onerror = () => reject(new Error("Failed to read image data"));
    fileReader.readAsDataURL(blob);
  });

const toDisplayableImage = async (imageRef, signal) => {
  if (imageRef.startsWith("data:image")) {
    return imageRef;
  }

  try {
    const imageResponse = await fetch(imageRef, {
      mode: "cors",
      headers: { Accept: "image/*" },
      signal,
    });
    if (!imageResponse.ok) {
      throw new Error(`Failed to fetch image: ${imageResponse.status}`);
    }
    const blob = await imageResponse.blob();
    return blobToDataUrl(blob);
  } catch (error) {
    // Texture loading can still use a remote URL if the image host blocks CORS reads.
    if (error.name === "AbortError") {
      throw error;
    }
    return imageRef;
  }
};

export const generateShirtImage = async (prompt, { signal } = {}) => {
  const apiKey = getRapidApiKey();
  if (!apiKey) {
    throw new Error(
      "Missing RapidAPI key. Set VITE_RAPIDAPI_KEY in your environment and restart the app."
    );
  }

  const params = new URLSearchParams({
    prompt: prompt.trim(),
    batch_size: "1",
    negative_prompt: DEFAULT_NEGATIVE_PROMPT,
  });

  const response = await fetch(`${config.rapidApi.url}?${params.toString()}`, {
    method: "GET",
    headers: {
      "x-rapidapi-key": apiKey,
      "x-rapidapi-host": config.rapidApi.host,
    },
    signal,
  });

  if (!response.ok) {
    throw new Error(await readErrorMessage(response));
  }

  const contentType = response.headers.get("content-type") || "";
  if (contentType.startsWith("image/")) {
    const blob = await response.blob();
    return blobToDataUrl(blob);
  }

  const payload = await response.json();
  const imageUrl = extractImageUrl(payload);
  if (!imageUrl) {
    throw new Error("Unexpected response format from API. Please try again.");
  }

  return toDisplayableImage(imageUrl, signal);
};
