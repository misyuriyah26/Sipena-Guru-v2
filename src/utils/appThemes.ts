import type { AppThemeId } from '../types/database';

export const APP_THEME_STORAGE_KEY = 'sipena_app_theme';

export interface AppThemeOption {
  id: AppThemeId;
  name: string;
  description: string;
  previewSidebar: string;
  previewCanvas: string;
  previewPrimary: string;
  previewAccent: string;
  isDarkSidebar: boolean;
}

export const APP_THEMES: AppThemeOption[] = [
  {
    id: 'madrasah-emerald',
    name: 'Zamrud Madrasah',
    description: 'Tema bawaan bersih bernuansa hijau zamrud dan emas khas madrasah.',
    previewSidebar: '#ffffff',
    previewCanvas: '#f5f7f6',
    previewPrimary: '#0f764a',
    previewAccent: '#a87b1b',
    isDarkSidebar: false,
  },
  {
    id: 'emerald-executive',
    name: 'Eksekutif Zamrud Gelap',
    description: 'Bilah menu hijau gelap elegan berpadu latar kerja terang kontras tinggi.',
    previewSidebar: '#0b291d',
    previewCanvas: '#f6f8f7',
    previewPrimary: '#0f764a',
    previewAccent: '#c99a2e',
    isDarkSidebar: true,
  },
  {
    id: 'ocean-sapphire',
    name: 'Safir Akademik',
    description: 'Palet biru safir modern yang tegas, jernih, dan profesional.',
    previewSidebar: '#ffffff',
    previewCanvas: '#f3f6fb',
    previewPrimary: '#1d4ed8',
    previewAccent: '#b45309',
    isDarkSidebar: false,
  },
  {
    id: 'royal-teal',
    name: 'Teal Samudra',
    description: 'Bilah menu teal gelap tenang dengan aksen biru-hijau seimbang.',
    previewSidebar: '#0f2933',
    previewCanvas: '#f4f8f9',
    previewPrimary: '#0f766e',
    previewAccent: '#a87b1b',
    isDarkSidebar: true,
  },
  {
    id: 'warm-classic',
    name: 'Klasik Nusantara',
    description: 'Nuansa kertas hangat nyaman di mata dengan bilah arsip gelap klasik.',
    previewSidebar: '#1b241f',
    previewCanvas: '#f8f6f0',
    previewPrimary: '#15803d',
    previewAccent: '#9a6715',
    isDarkSidebar: true,
  },
];

const VALID_THEME_SET = new Set<AppThemeId>(APP_THEMES.map((t) => t.id));

export function normalizeAppTheme(value: unknown): AppThemeId {
  if (typeof value === 'string' && VALID_THEME_SET.has(value as AppThemeId)) {
    return value as AppThemeId;
  }
  return 'madrasah-emerald';
}

export function getStoredAppTheme(): AppThemeId {
  try {
    if (typeof window === 'undefined') return 'madrasah-emerald';
    return normalizeAppTheme(window.localStorage.getItem(APP_THEME_STORAGE_KEY));
  } catch {
    return 'madrasah-emerald';
  }
}

export function applyAppTheme(themeId: AppThemeId | string | null | undefined): AppThemeId {
  const normalized = normalizeAppTheme(themeId);
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.appTheme = normalized;
  }
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(APP_THEME_STORAGE_KEY, normalized);
      window.dispatchEvent(new CustomEvent('sipena-theme-change', { detail: normalized }));
    }
  } catch {
    // ignore storage failures
  }
  return normalized;
}

export type ColorMode = 'light' | 'dark';

export const COLOR_MODE_STORAGE_KEY = 'sipena_color_mode';

export function normalizeColorMode(value: unknown): ColorMode {
  return value === 'dark' ? 'dark' : 'light';
}

export function getStoredColorMode(): ColorMode {
  try {
    if (typeof window === 'undefined') return 'light';
    return normalizeColorMode(window.localStorage.getItem(COLOR_MODE_STORAGE_KEY));
  } catch {
    return 'light';
  }
}

export function applyColorMode(mode: ColorMode | string | null | undefined): ColorMode {
  const normalized = normalizeColorMode(mode);
  if (typeof document !== 'undefined') {
    const isDark = normalized === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    document.documentElement.style.colorScheme = normalized;
  }
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(COLOR_MODE_STORAGE_KEY, normalized);
      window.dispatchEvent(new CustomEvent('sipena-color-mode-change', { detail: normalized }));
    }
  } catch {
    // ignore storage failures
  }
  return normalized;
}

export function toggleColorMode(): ColorMode {
  const current =
    typeof document !== 'undefined' && document.documentElement.classList.contains('dark')
      ? 'dark'
      : 'light';
  return applyColorMode(current === 'dark' ? 'light' : 'dark');
}

