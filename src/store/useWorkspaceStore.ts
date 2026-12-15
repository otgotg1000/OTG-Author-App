import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type WorkspaceViewMode = 'editor' | 'corkboard' | 'outliner' | 'story_bible';
export type StoryBibleTab = 'characters' | 'locations' | 'timeline' | 'lore';

interface WorkspaceState {
  activeProjectId: string | null;
  activeChapterId: string | null;
  activeSceneId: string | null;
  activeResearchId: string | null;
  viewMode: WorkspaceViewMode;
  storyBibleTab: StoryBibleTab;
  isBinderOpen: boolean;
  isInspectorOpen: boolean;
  isFocusMode: boolean;
  isTypewriterMode: boolean;
  isParagraphFocus: boolean;
  setActiveProjectId: (id: string | null) => void;
  setActiveChapterId: (id: string | null) => void;
  setActiveSceneId: (id: string | null) => void;
  setActiveResearchId: (id: string | null) => void;
  setViewMode: (mode: WorkspaceViewMode) => void;
  setStoryBibleTab: (tab: StoryBibleTab) => void;
  toggleBinder: () => void;
  toggleInspector: () => void;
  setFocusMode: (enabled: boolean) => void;
  toggleFocusMode: () => void;
  toggleTypewriterMode: () => void;
  toggleParagraphFocus: () => void;
}

export const useWorkspaceStore = create<WorkspaceState>()(
  persist(
    (set) => ({
      activeProjectId: null,
      activeChapterId: null,
      activeSceneId: null,
      activeResearchId: null,
      viewMode: 'editor',
      storyBibleTab: 'characters',
      isBinderOpen: true,
      isInspectorOpen: true,
      isFocusMode: false,
      isTypewriterMode: false,
      isParagraphFocus: false,

      setActiveProjectId: (activeProjectId) =>
        set({
          activeProjectId,
          activeChapterId: null,
          activeSceneId: null,
          activeResearchId: null,
        }),
      setActiveChapterId: (activeChapterId) => set({ activeChapterId }),
      setActiveSceneId: (activeSceneId) =>
        set({ activeSceneId, activeResearchId: null, viewMode: 'editor' }),
      setActiveResearchId: (activeResearchId) =>
        set({ activeResearchId, activeSceneId: null, viewMode: 'editor' }),
      setViewMode: (viewMode) => set({ viewMode }),
      setStoryBibleTab: (storyBibleTab) => set({ storyBibleTab, viewMode: 'story_bible' }),
      toggleBinder: () => set((s) => ({ isBinderOpen: !s.isBinderOpen })),
      toggleInspector: () => set((s) => ({ isInspectorOpen: !s.isInspectorOpen })),
      setFocusMode: (isFocusMode) => set({ isFocusMode }),
      toggleFocusMode: () => set((s) => ({ isFocusMode: !s.isFocusMode })),
      toggleTypewriterMode: () => set((s) => ({ isTypewriterMode: !s.isTypewriterMode })),
      toggleParagraphFocus: () => set((s) => ({ isParagraphFocus: !s.isParagraphFocus })),
    }),
    {
      name: 'aksara-workspace-state',
      partialize: (state) => ({
        activeProjectId: state.activeProjectId,
        activeChapterId: state.activeChapterId,
        activeSceneId: state.activeSceneId,
        viewMode: state.viewMode,
        isBinderOpen: state.isBinderOpen,
        isInspectorOpen: state.isInspectorOpen,
      }),
    }
  )
);
