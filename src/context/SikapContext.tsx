import React, { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db, googleProvider } from '../firebase';
import { handleFirestoreError, OperationType } from '../utils/firestoreErrors';
import { createInitialSeedState, DEMO_ROLE_CONTEXTS, ROLE_LABELS } from '../domain/seedData';
import { ModuleKey, RoleAssignmentContext, SikapState } from '../domain/types';
import { canAccessModule, EngineResult, getAllowedModules } from '../domain/sikapEngine';

const STORAGE_KEY = 'sikap_manbaul_huda_state_v1';

interface BannerFeedback {
  type: 'success' | 'error';
  message: string;
}

interface SikapContextValue {
  state: SikapState;
  activeContext: RoleAssignmentContext | null;
  activeModule: ModuleKey;
  setActiveModule: (mod: ModuleKey) => void;
  firebaseUser: User | null;
  authReady: boolean;
  isDemoMode: boolean;
  feedback: BannerFeedback | null;
  clearFeedback: () => void;
  showFeedback: (type: 'success' | 'error', message: string) => void;
  signInDemo: (ctx: RoleAssignmentContext) => void;
  switchRoleContext: (ctx: RoleAssignmentContext) => void;
  signInGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  runEngineAction: <T>(fn: (s: SikapState, ctx: RoleAssignmentContext) => EngineResult<T>) => EngineResult<T>;
  resetDemoData: () => void;
  syncToFirestore: () => Promise<void>;
}

const SikapContext = createContext<SikapContextValue | null>(null);

function loadPersistedState(): SikapState {
  if (typeof window === 'undefined') return createInitialSeedState();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialSeedState();
    const parsed = JSON.parse(raw) as SikapState;
    if (parsed && parsed.foundation && Array.isArray(parsed.units) && Array.isArray(parsed.invoices)) {
      return parsed;
    }
  } catch {
    // ignore corrupt storage
  }
  return createInitialSeedState();
}

export const SikapProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<SikapState>(() => loadPersistedState());
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isDemoMode, setIsDemoMode] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') return true;
    }
    return false;
  });
  const [activeContext, setActiveContext] = useState<RoleAssignmentContext | null>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') {
        return DEMO_ROLE_CONTEXTS[1]; // Bendahara Yayasan default on autostart
      }
    }
    return null;
  });
  const [activeModule, setActiveModuleState] = useState<ModuleKey>('dashboard');
  const [feedback, setFeedback] = useState<BannerFeedback | null>(null);

  // Persist workspace state locally so reloads preserve operational data
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore quota
    }
  }, [state]);

  // Auth Readiness Gate (Firebase Web SDK)
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (user) {
        setIsDemoMode(false);
        const isFoundationOwnerEmail =
          user.email?.toLowerCase() === 'lp.manbaulhuda@gmail.com' && user.emailVerified;
        const resolvedRole = isFoundationOwnerEmail ? 'administrator' : 'orang_tua';
        try {
          const snap = await getDoc(doc(db, 'users', user.uid));
          if (!snap.exists()) {
            await setDoc(doc(db, 'users', user.uid), {
              uid: user.uid,
              displayName: user.displayName || user.email || 'Pengguna SIKAP',
              activeRole: resolvedRole,
              foundationId: state.foundation.id,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            await setDoc(doc(db, 'users', user.uid, 'private', 'contact'), {
              uid: user.uid,
              email: user.email || 'unknown@example.com',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
          const loadedData = snap.exists() ? snap.data() : null;
          const roleToUse = (loadedData?.activeRole as RoleAssignmentContext['role']) || resolvedRole;
          const matchedDemo =
            DEMO_ROLE_CONTEXTS.find((c) => c.role === roleToUse) ?? DEMO_ROLE_CONTEXTS[5];
          setActiveContext({
            ...matchedDemo,
            userId: user.uid,
            displayName: user.displayName || matchedDemo.displayName,
            email: user.email || matchedDemo.email,
          });
        } catch (err) {
          // Do not block UI if user hasn't verified email or Firestore rule blocks non-member
          console.warn('Firestore user profile sync note:', err);
          setActiveContext({
            ...DEMO_ROLE_CONTEXTS[isFoundationOwnerEmail ? 0 : 5],
            userId: user.uid,
            displayName: user.displayName || 'Pengguna Google',
            email: user.email || '',
          });
        }
      }
    });
    return unsub;
  }, [state.foundation.id]);

  const showFeedback = (type: 'success' | 'error', message: string) => {
    setFeedback({ type, message });
  };

  const clearFeedback = () => setFeedback(null);

  const setActiveModule = (mod: ModuleKey) => {
    if (activeContext && !canAccessModule(activeContext.role, mod)) {
      showFeedback('error', 'Akses ditolak: peran Anda tidak memiliki kewenangan pada modul tersebut.');
      return;
    }
    setActiveModuleState(mod);
    setFeedback(null);
  };

  const signInDemo = (ctx: RoleAssignmentContext) => {
    setIsDemoMode(true);
    setActiveContext(ctx);
    setActiveModuleState('dashboard');
    setFeedback(null);
  };

  const switchRoleContext = (ctx: RoleAssignmentContext) => {
    setActiveContext(ctx);
    const allowed = getAllowedModules(ctx.role);
    if (!allowed.includes(activeModule)) {
      setActiveModuleState('dashboard');
    }
    setFeedback({
      type: 'success',
      message: `Konteks kerja dialihkan ke ${ctx.displayName} (${ROLE_LABELS[ctx.role]}).`,
    });
  };

  const signInGoogle = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      showFeedback('success', 'Berhasil masuk dengan akun Google.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal masuk dengan Google.';
      showFeedback('error', msg);
    }
  };

  const logout = async () => {
    if (firebaseUser) {
      await signOut(auth);
    }
    setIsDemoMode(false);
    setActiveContext(null);
    setActiveModuleState('dashboard');
    setFeedback(null);
  };

  const runEngineAction = <T,>(
    fn: (s: SikapState, ctx: RoleAssignmentContext) => EngineResult<T>
  ): EngineResult<T> => {
    if (!activeContext) {
      return { ok: false, error: 'Sesi pengguna belum aktif.' };
    }
    const result = fn(state, activeContext);
    if (result.ok) {
      setState(result.state);
    } else {
      showFeedback('error', result.error);
    }
    return result;
  };

  const resetDemoData = () => {
    const fresh = createInitialSeedState();
    setState(fresh);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
    showFeedback('success', 'Data simulasi SIKAP berhasil dikembalikan ke kondisi awal.');
  };

  const syncToFirestore = async () => {
    if (!authReady || !firebaseUser) {
      showFeedback('error', 'Masuk dengan akun Google terlebih dahulu untuk menyinkronkan ke Cloud Firestore.');
      return;
    }
    const fId = state.foundation.id;
    const fPath = `foundations/${fId}`;
    try {
      await setDoc(
        doc(db, 'foundations', fId),
        {
          id: fId,
          code: state.foundation.code,
          name: state.foundation.name,
          address: state.foundation.address,
          ownerId: firebaseUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      await setDoc(
        doc(db, 'foundations', fId, 'members', firebaseUser.uid),
        {
          uid: firebaseUser.uid,
          displayName: activeContext?.displayName || firebaseUser.displayName || 'Administrator',
          role: activeContext?.role || 'administrator',
          status: 'active',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      for (const unit of state.units.slice(0, 10)) {
        await setDoc(
          doc(db, 'foundations', fId, 'units', unit.id),
          {
            id: unit.id,
            foundationId: fId,
            unitCode: unit.unitCode,
            unitName: unit.unitName,
            address: unit.address,
            phone: unit.phone,
            principalName: unit.principalName,
            status: unit.status,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      }
      showFeedback('success', 'Profil yayasan & master unit berhasil disinkronkan ke Cloud Firestore.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, fPath);
    }
  };

  return (
    <SikapContext.Provider
      value={{
        state,
        activeContext,
        activeModule,
        setActiveModule,
        firebaseUser,
        authReady,
        isDemoMode,
        feedback,
        clearFeedback,
        showFeedback,
        signInDemo,
        switchRoleContext,
        signInGoogle,
        logout,
        runEngineAction,
        resetDemoData,
        syncToFirestore,
      }}
    >
      {children}
    </SikapContext.Provider>
  );
};

export function useSikap(): SikapContextValue {
  const ctx = useContext(SikapContext);
  if (!ctx) throw new Error('useSikap must be used within SikapProvider');
  return ctx;
}
