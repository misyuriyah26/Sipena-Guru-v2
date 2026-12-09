import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import {
  applyAppTheme,
  applyColorMode,
  getStoredAppTheme,
  getStoredColorMode,
} from './utils/appThemes';

applyAppTheme(getStoredAppTheme());
applyColorMode(getStoredColorMode());

createRoot(document.getElementById('root')!).render(<App />);
