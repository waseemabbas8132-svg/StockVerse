import { useCallback, useState } from 'react';

const STORAGE_KEY = 'nexora_favorites';

const read = () => {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(stored) ? stored : [];
  } catch {
    return [];
  }
};

/**
 * Client-side favorites (localStorage). Server-side persistence can replace
 * the read/write layer later without touching the consuming components.
 */
export default function useFavorites() {
  const [favorites, setFavorites] = useState(read);

  const toggleFavorite = useCallback((id) => {
    setFavorites((current) => {
      const next = current.includes(id)
        ? current.filter((existingId) => existingId !== id)
        : [...current, id];
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const isFavorite = useCallback((id) => favorites.includes(id), [favorites]);

  return { favorites, toggleFavorite, isFavorite };
}
