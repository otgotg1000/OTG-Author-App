import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type ThemeMode = 'dark' | 'light';
export type EditorFontFamily = 'serif' | 'sans' | 'mono';

export interface ThemePreferencesState {
  theme: ThemeMode;
  editorFontFamily: EditorFontFamily;
  editorFontSize: number; // px (14 - 24)
  editorLineHeight: number; // ratio (1.4 - 2.1)
  editorMaxWidth: number; // ch (55 - 85)
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  setEditorFontFamily: (family: EditorFontFamily) => void;
  setEditorFontSize: (size: number) => void;
  setEditorLineHeight: (lineHeight: number) => void;
  setEditorMaxWidth: (maxWidth: number) => void;
  resetTypography: () => void;
}

export function applyThemeToDocument(theme: ThemeMode): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (theme === 'dark') {
    root.classList.add('dark');
    root.style.colorScheme = 'dark';
  } else {
    root.classList.remove('dark');
    root.style.colorScheme = 'light';
  }
  const metaThemeColor = document.querySelector('meta[name="theme-color"]');
  if (metaThemeColor) {
    metaThemeColor.setAttribute('content', theme === 'dark' ? '#16161A' : '#FAF8F5');
  }
}

export const useThemeStore = create<ThemePreferencesState>()(
  persist(
    (set, get) => ({
      theme: 'dark',
      editorFontFamily: 'serif',
      editorFontSize: 18,
      editorLineHeight: 1.75,
      editorMaxWidth: 68,

      setTheme: (theme) => {
        applyThemeToDocument(theme);
        set({ theme });
      },

      toggleTheme: () => {
        const next: ThemeMode = get().theme === 'dark' ? 'light' : 'dark';
        applyThemeToDocument(next);
        set({ theme: next });
      },

      setEditorFontFamily: (editorFontFamily) => set({ editorFontFamily }),
      setEditorFontSize: (editorFontSize) =>
        set({ editorFontSize: Math.min(24, Math.max(14, editorFontSize)) }),
      setEditorLineHeight: (editorLineHeight) =>
        set({ editorLineHeight: Math.min(2.1, Math.max(1.4, Number(editorLineHeight.toFixed(2)))) }),
      setEditorMaxWidth: (editorMaxWidth) =>
        set({ editorMaxWidth: Math.min(85, Math.max(55, editorMaxWidth)) }),

      resetTypography: () =>
        set({
          editorFontFamily: 'serif',
          editorFontSize: 18,
          editorLineHeight: 1.75,
          editorMaxWidth: 68,
        }),
    }),
    {
      name: 'aksara-theme-prefs',
      onRehydrateStorage: () => (state) => {
        if (state) {
          applyThemeToDocument(state.theme);
        }
      },
    }
  )
);
