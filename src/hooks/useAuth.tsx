import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth } from '../lib/firebase';
import { authService } from '../services/authService';
import type { Profile } from '../types/database';

interface AuthContextValue {
  loading: boolean;
  user: User | null;
  profile: Profile | null;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function clearLegacyLocalAuthStorage() {
  try {
    localStorage.removeItem('sipena_local_teacher');
    localStorage.removeItem('sipena_local_profile');
  } catch {
    // Ignore storage access errors
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState<boolean>(true);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);

  const loadProfile = async (firebaseUser: User) => {
    try {
      await firebaseUser.getIdToken();
      const ensured = await authService.ensureProfile(firebaseUser);
      setProfile(ensured);
    } catch (err) {
      console.warn('Gagal menyinkronkan profil pengguna saat masuk:', err);
      setProfile(null);
    }
  };

  useEffect(() => {
    clearLegacyLocalAuthStorage();

    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        await loadProfile(nextUser);
      } else {
        setProfile(null);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const refreshProfile = async () => {
    if (user) {
      const next = await authService.getProfile(user.uid);
      if (next) setProfile(next);
    }
  };

  const signOut = async () => {
    clearLegacyLocalAuthStorage();
    await authService.signOut();
    setUser(null);
    setProfile(null);
  };

  return (
    <AuthContext.Provider
      value={{
        loading,
        user,
        profile,
        refreshProfile,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth harus digunakan di dalam AuthProvider.');
  }
  return ctx;
}
