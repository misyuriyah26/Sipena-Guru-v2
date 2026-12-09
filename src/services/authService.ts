import { signInWithPopup, signOut, type User } from 'firebase/auth';
import { apiRequest } from '../lib/apiClient';
import { auth, googleProvider } from '../lib/firebase';
import type { Profile } from '../types/database';

const pendingProfileEnsures = new Map<string, Promise<Profile>>();

export const authService = {
  async signInWithGoogle(): Promise<User> {
    const result = await signInWithPopup(auth, googleProvider);
    const user = result.user;
    await user.getIdToken();
    try {
      await this.ensureProfile(user);
    } catch (err) {
      // Non-fatal: AuthProvider onAuthStateChanged will retry profile sync
      console.warn('Profil belum sempat dibuat saat login, akan disinkronkan otomatis:', err);
    }
    return user;
  },

  async signOut(): Promise<void> {
    await signOut(auth);
  },

  async ensureProfile(user: User): Promise<Profile> {
    const existingPromise = pendingProfileEnsures.get(user.uid);
    if (existingPromise) {
      return existingPromise;
    }

    const promise = (async () => {
      const fallbackName = (
        user.displayName ||
        user.email?.split('@')[0] ||
        'Guru MI'
      ).slice(0, 120);
      const res = await apiRequest<{ data: Profile }>('/api/db/profile/ensure', {
        method: 'POST',
        body: {
          full_name: fallbackName,
          email: user.email ?? null,
          avatar_url: user.photoURL ?? null,
        },
      });
      return res.data;
    })();

    pendingProfileEnsures.set(user.uid, promise);
    try {
      return await promise;
    } finally {
      pendingProfileEnsures.delete(user.uid);
    }
  },

  async getProfile(_userId: string): Promise<Profile | null> {
    const res = await apiRequest<{ data: Profile | null }>('/api/db/profile');
    return res.data;
  },

  async updateProfile(
    _userId: string,
    payload: { full_name: string; email?: string | null; avatar_url?: string | null }
  ): Promise<Profile> {
    const res = await apiRequest<{ data: Profile }>('/api/db/profile', {
      method: 'PUT',
      body: payload,
    });
    return res.data;
  },
};
