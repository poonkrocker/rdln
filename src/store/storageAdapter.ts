import type { StateStorage } from 'zustand/middleware';

/**
 * Storage adapter ready to swap from localStorage to @capacitor/preferences
 * when packaging Android/iOS builds.
 */
export const tycoonStorageAdapter: StateStorage = {
  getItem: (name: string): string | null => {
    try {
      return typeof window !== 'undefined' ? window.localStorage.getItem(name) : null;
    } catch {
      return null;
    }
  },
  setItem: (name: string, value: string): void => {
    try {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(name, value);
      }
    } catch {
      // Ignore quota / privacy mode failures gracefully
    }
  },
  removeItem: (name: string): void => {
    try {
      if (typeof window !== 'undefined') {
        window.localStorage.removeItem(name);
      }
    } catch {
      // Ignore storage removal errors gracefully
    }
  },
};
