export type HomePosterCorners = 'rounded' | 'square';

const STORAGE_KEY = 'pianke-home-poster-corners';

export function getHomePosterCorners(): HomePosterCorners {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'square' ? 'square' : 'rounded';
  } catch {
    return 'rounded';
  }
}

export function saveHomePosterCorners(corners: HomePosterCorners) {
  localStorage.setItem(STORAGE_KEY, corners);
}
