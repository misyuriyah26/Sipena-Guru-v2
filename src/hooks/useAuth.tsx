import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth } from '../lib/firebase';
import { authService } from '../services/authService';
import type { Profile } from '../types/database';

interface AuthContextValue {
  loading: boolean;
  user: any | null;
  profile: Profile | null;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
  signInLocalTeacher: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState<boolean>(true);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [localUser, setLocalUser] = useState<any | null>(() => {
    try {
      const saved = localStorage.getItem('sipena_local_teacher');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [profile, setProfile] = useState<Profile | null>(() => {
    try {
      const savedP = localStorage.getItem('sipena_local_profile');
      return savedP ? JSON.parse(savedP) : null;
    } catch {
      return null;
    }
  });

  const activeUser = localUser || firebaseUser;

  const loadProfile = async (firebaseUsr: User) => {
    try {
      const ensured = await authService.ensureProfile(firebaseUsr);
      setProfile(ensured);
      localStorage.setItem('sipena_local_profile', JSON.stringify(ensured));
    } catch {
      // keep fallback
    }
  };

  useEffect(() => {
    if (localUser) {
      setLoading(false);
      return;
    }
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setFirebaseUser(nextUser);
      if (nextUser) {
        await loadProfile(nextUser);
      } else if (!localUser) {
        setProfile(null);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, [localUser]);

  const signInLocalTeacher = () => {
    const mockUser = {
      uid: 'local_teacher_misyuriyah26',
      email: 'misyuriyah26@gmail.com',
      displayName: 'Ibu Misyuriyah, S.Pd.I',
      emailVerified: true,
      isAnonymous: false,
    };
    const mockProfile: Profile = {
      id: 'local_teacher_misyuriyah26',
      userId: 'local_teacher_misyuriyah26',
      full_name: 'Ibu Misyuriyah, S.Pd.I',
      email: 'misyuriyah26@gmail.com',
      avatar_url: null,
      role: 'teacher',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    localStorage.setItem('sipena_local_teacher', JSON.stringify(mockUser));
    localStorage.setItem('sipena_local_profile', JSON.stringify(mockProfile));
    setLocalUser(mockUser);
    setProfile(mockProfile);
    setLoading(false);
  };

  const refreshProfile = async () => {
    if (localUser && profile) return;
    if (activeUser) {
      const next = await authService.getProfile(activeUser.uid);
      if (next) {
        setProfile(next);
        localStorage.setItem('sipena_local_profile', JSON.stringify(next));
      }
    }
  };

  const signOut = async () => {
    try {
      await authService.signOut();
    } catch {}
    localStorage.removeItem('sipena_local_teacher');
    localStorage.removeItem('sipena_local_profile');
    setLocalUser(null);
    setFirebaseUser(null);
    setProfile(null);
  };

  return (
    <AuthContext.Provider
      value={{
        loading,
        user: activeUser,
        profile,
        refreshProfile,
        signOut,
        signInLocalTeacher,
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
