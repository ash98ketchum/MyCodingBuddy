// frontend/src/store/index.ts
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { User, Submission } from '@/types';
import { CODE_TEMPLATES } from '@/components/problem/codeTemplates';

// Drafts are saved per account, so people sharing a browser never see each other's code
const VISITOR = 'visitor';
const draftOwner = (user: User | null) => (!user || user.id === 'guest' ? VISITOR : user.id);

interface AuthState {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  isGuest: boolean;
  setAuth: (user: User, token: string) => void;
  loginAsGuest: () => void;
  logout: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      token: null,
      isAuthenticated: false,
      isGuest: false,
      setAuth: (user, token) => {
        localStorage.setItem('token', token);
        localStorage.setItem('user', JSON.stringify(user));
        const signedInNow = draftOwner(useAuthStore.getState().user) === VISITOR;
        set({ user, token, isAuthenticated: true, isGuest: false });
        if (signedInNow) useProblemStore.getState().claimVisitorDrafts(user.id);
      },
      loginAsGuest: () => {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        set({
          user: { id: 'guest', username: 'Guest', name: 'Guest', email: 'guest@codingbuddy.dev', role: 'STUDENT' } as any,
          token: null,
          isAuthenticated: true,
          isGuest: true,
        });
      },
      logout: () => {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        set({ user: null, token: null, isAuthenticated: false, isGuest: false });
        useEditorStore.getState().setCode('');
        useProblemStore.getState().setLatestResult(null);
      },
    }),
    {
      name: 'auth-storage',
      storage: {
        getItem: (name) => {
          const str = localStorage.getItem(name);
          return str ? JSON.parse(str) : null;
        },
        setItem: (name, value) => {
          localStorage.setItem(name, JSON.stringify(value));
        },
        removeItem: (name) => localStorage.removeItem(name),
      },
    }
  )
);

interface EditorState {
  code: string;
  language: string;
  theme: string;
  fontSize: number;
  tabSize: number;
  setCode: (code: string) => void;
  setLanguage: (language: string) => void;
  setTheme: (theme: string) => void;
  setFontSize: (size: number) => void;
  setTabSize: (size: number) => void;
  reset: () => void;
}

export const useEditorStore = create<EditorState>()(
  persist(
    (set) => ({
      code: '',
      language: 'JAVASCRIPT',
      theme: 'premium-dark',
      fontSize: 14,
      tabSize: 2,
      setCode: (code) => set({ code }),
      setLanguage: (language) => set({ language }),
      setTheme: (theme) => set({ theme }),
      setFontSize: (fontSize) => set({ fontSize }),
      setTabSize: (tabSize) => set({ tabSize }),
      reset: () => set({ code: '', language: 'JAVASCRIPT' }),
    }),
    {
      name: 'editor-storage',
    }
  )
);

// ── Problem workspace store ───────────────────────────────────────────────────
export type LeftTab = 'description' | 'guide' | 'discussion' | 'submissions' | 'results';

const ownedKey = (key: string) => `${draftOwner(useAuthStore.getState().user)}/${key}`;
const isUntouched = (code: string) => !code.trim() || Object.values(CODE_TEMPLATES).includes(code);

interface ProblemState {
  // Code persisted per "owner/slug:language" key; callers pass "slug:language"
  codeMap: Record<string, string>;
  setCodeForKey: (key: string, code: string) => void;
  getCodeForKey: (key: string) => string;
  /** The language used last, per "owner/slug"; "owner/" is the choice for problems not opened yet. */
  languageMap: Record<string, string>;
  getLanguageFor: (slug: string) => string;
  chooseLanguage: (slug: string, language: string) => void;
  /** Puts code in a problem's editor. Asks first if that would replace other code, and returns whether it did. */
  loadCode: (slug: string, code: string, language: string) => boolean;
  /** Moves code written before signing in to the account. */
  claimVisitorDrafts: (userId: string) => void;

  activeLeftTab: LeftTab;
  setActiveLeftTab: (tab: LeftTab) => void;

  latestResult: Submission | null;
  setLatestResult: (result: Submission | null) => void;

  /** Shows the problem list as one line per problem. */
  compactList: boolean;
  setCompactList: (compact: boolean) => void;

  // Width of the left panel (% of total)
  leftPanelWidth: number;
  setLeftPanelWidth: (w: number) => void;
}

export const useProblemStore = create<ProblemState>()(
  persist(
    (set, get) => ({
      codeMap: {},
      setCodeForKey: (key, code) =>
        set((s) => {
          const [slug, language] = key.split(':');
          return {
            codeMap: { ...s.codeMap, [ownedKey(key)]: code },
            ...(!isUntouched(code) && { languageMap: { ...s.languageMap, [ownedKey(slug)]: language } }),
          };
        }),
      getCodeForKey: (key) => get().codeMap[ownedKey(key)] ?? '',
      languageMap: {},
      getLanguageFor: (slug) => {
        const { languageMap, getCodeForKey } = get();
        if (languageMap[ownedKey(slug)]) return languageMap[ownedKey(slug)];
        const preferred = languageMap[ownedKey('')] ?? 'JAVASCRIPT';
        // Code saved before languages were remembered
        const languages = [preferred, ...Object.keys(CODE_TEMPLATES)];
        return languages.find((language) => !isUntouched(getCodeForKey(`${slug}:${language}`))) ?? preferred;
      },
      chooseLanguage: (slug, language) =>
        set((s) => ({ languageMap: { ...s.languageMap, [ownedKey(slug)]: language, [ownedKey('')]: language } })),
      loadCode: (slug, code, language) => {
        const saved = get().getCodeForKey(`${slug}:${language}`);
        if (!isUntouched(saved) && saved !== code && !window.confirm('Replace the code in your editor with this submission?')) {
          return false;
        }
        get().setCodeForKey(`${slug}:${language}`, code);
        get().chooseLanguage(slug, language);
        return true;
      },
      claimVisitorDrafts: (userId) =>
        set((s) => {
          const codeMap: Record<string, string> = {};
          const claimed: Record<string, string> = {};
          for (const [key, code] of Object.entries(s.codeMap)) {
            if (!key.startsWith(`${VISITOR}/`)) codeMap[key] = code;
            else if (!isUntouched(code)) claimed[`${userId}/${key.slice(VISITOR.length + 1)}`] = code;
          }
          const languageMap: Record<string, string> = {};
          for (const [key, language] of Object.entries(s.languageMap)) {
            const slug = key.startsWith(`${VISITOR}/`) ? key.slice(VISITOR.length + 1) : null;
            if (slug === null) languageMap[key] = language;
            else if (`${userId}/${slug}:${language}` in claimed) languageMap[`${userId}/${slug}`] ??= language;
          }
          return { codeMap: { ...claimed, ...codeMap }, languageMap };
        }),

      activeLeftTab: 'description',
      setActiveLeftTab: (tab) => set({ activeLeftTab: tab }),

      latestResult: null,
      setLatestResult: (result) => set({ latestResult: result }),

      compactList: false,
      setCompactList: (compactList) => set({ compactList }),

      leftPanelWidth: 42,
      setLeftPanelWidth: (w) => set({ leftPanelWidth: w }),
    }),
    {
      name: 'problem-workspace',
      version: 1,
      // Version 0 keys had no owner; they belong to whoever is still signed in
      migrate: (saved: any) => ({
        ...saved,
        codeMap: Object.fromEntries(
          Object.entries(saved?.codeMap ?? {}).map(([key, code]) => [ownedKey(key), code])
        ),
      }),
      // Only persist layout + code, NOT transient result
      partialize: (s) => ({
        codeMap: s.codeMap,
        languageMap: s.languageMap,
        compactList: s.compactList,
        leftPanelWidth: s.leftPanelWidth,
      }),
    }
  )
);
