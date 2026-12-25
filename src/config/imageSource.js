// Keep Wikimedia search active while RapidAPI quotas recover.
// After text-to-image7 refreshes, set this to 'text-to-image7' and redeploy.
export const IMAGE_SOURCE = 'wikimedia';

export const isWikimediaSearch = IMAGE_SOURCE === 'wikimedia';
