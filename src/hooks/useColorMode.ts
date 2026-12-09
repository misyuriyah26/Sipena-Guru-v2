import { useCallback, useEffect, useState } from 'react';
import {
  applyColorMode,
  COLOR_MODE_STORAGE_KEY,
  getStoredColorMode,
  normalizeColorMode,
  type ColorMode,
} from '../utils/appThemes';

export function useColorMode() {
  const [colorMode, setColorModeState] = useState<ColorMode>(() => getStoredColorMode());

  useEffect(() => {
    const sync = () => setColorModeState(getStoredColorMode());
    const onCustom = (e: Event) => {
      const detail = (e as CustomEvent<ColorMode>).detail;
      setColorModeState(normalizeColorMode(detail));
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === COLOR_MODE_STORAGE_KEY) {
        applyColorMode(normalizeColorMode(e.newValue));
      }
    };
    window.addEventListener('sipena-color-mode-change', onCustom);
    window.addEventListener('storage', onStorage);
    sync();
    return () => {
      window.removeEventListener('sipena-color-mode-change', onCustom);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const setColorMode = useCallback((mode: ColorMode) => {
    const applied = applyColorMode(mode);
    setColorModeState(applied);
  }, []);

  const toggle = useCallback(() => {
    setColorMode(colorMode === 'dark' ? 'light' : 'dark');
  }, [colorMode, setColorMode]);

  return {
    colorMode,
    isDark: colorMode === 'dark',
    setColorMode,
    toggleColorMode: toggle,
  };
}
