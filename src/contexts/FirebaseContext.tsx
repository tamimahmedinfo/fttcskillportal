import {
  Component,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ErrorInfo,
  type ReactNode,
} from 'react';
import {
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  ADMIN_EMAIL,
  FIREBASE_CONFIG,
  OperationType,
  auth,
  cleanUndefined,
  db,
  googleProvider,
  handleFirestoreError,
  recheckConnection,
  safeUrl,
  testConnection,
  truncStr,
  type ConnectionCheckStatus,
} from '../lib/firebase';
import type { AdminRoleType } from '../types';

interface FirebaseContextValue {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  adminRole: AdminRoleType | null;
  authBusy: boolean;
  authError: string | null;
  connectionStatus: ConnectionCheckStatus;
  projectId: string;
  databaseId: string;
  signInWithGoogle: () => Promise<User | null>;
  signInWithGoogleResult: () => Promise<{ user: User | null; error?: string; cancelled?: boolean }>;
  signInWithEmail: (email: string, password: string) => Promise<{ user: User | null; error?: string }>;
  sendPasswordReset: (email: string) => Promise<{ ok: boolean; message: string }>;
  signOutUser: () => Promise<void>;
  refreshConnection: () => Promise<ConnectionCheckStatus>;
}

const FirebaseContext = createContext<FirebaseContextValue | null>(null);

async function syncUserMetadata(firebaseUser: User): Promise<void> {
  if (!firebaseUser.emailVerified) return;
  const userRef = doc(db, 'users', firebaseUser.uid);
  try {
    const snap = await getDoc(userRef);
    const displayName = truncStr(
      firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'ব্যবহারকারী',
      120
    );
    const photoUrl = safeUrl(firebaseUser.photoURL, 500);
    if (!snap.exists()) {
      await setDoc(
        userRef,
        cleanUndefined({
          uid: firebaseUser.uid,
          email: truncStr(firebaseUser.email, 160) || undefined,
          displayName,
          photoUrl,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    } else {
      await setDoc(
        userRef,
        cleanUndefined({
          displayName,
          photoUrl,
          updatedAt: serverTimestamp(),
        }),
        { merge: true }
      );
    }
  } catch (error) {
    // Log structured context without crashing the entire portal boot
    try {
      handleFirestoreError(error, OperationType.WRITE, `users/${firebaseUser.uid}`);
    } catch {
      // handled in console
    }
  }
}

export function FirebaseProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminRole, setAdminRole] = useState<AdminRoleType | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionCheckStatus>('checking');

  useEffect(() => {
    let active = true;
    testConnection().then((status) => {
      if (active) setConnectionStatus(status);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let mounted = true;
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      if (!mounted) return;
      setUser(nextUser);
      setAuthError(null);

      if (!nextUser) {
        setIsAdmin(false);
        setAdminRole(null);
        setAuthReady(true);
        return;
      }

      const isVerifiedBootAdmin =
        nextUser.emailVerified &&
        nextUser.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase();

      if (isVerifiedBootAdmin) {
        setIsAdmin(true);
        setAdminRole('super_admin');
        setAuthReady(true);
        void syncUserMetadata(nextUser);
        return;
      }

      try {
        const adminSnap = await getDoc(doc(db, 'admins', nextUser.uid));
        if (!mounted) return;
        if (adminSnap.exists()) {
          const data = adminSnap.data() as { role?: AdminRoleType };
          setIsAdmin(true);
          setAdminRole(data.role || 'operator');
        } else {
          setIsAdmin(false);
          setAdminRole(null);
        }
      } catch {
        if (!mounted) return;
        setIsAdmin(false);
        setAdminRole(null);
      } finally {
        if (mounted) {
          setAuthReady(true);
        }
      }

      void syncUserMetadata(nextUser);
    });

    return () => {
      mounted = false;
      unsubscribe();
    };
  }, []);

  const signInWithGoogleResult = useCallback(
    async (): Promise<{ user: User | null; error?: string; cancelled?: boolean }> => {
      setAuthBusy(true);
      setAuthError(null);
      try {
        const result = await signInWithPopup(auth, googleProvider);
        return { user: result.user };
      } catch (error) {
        const code =
          typeof error === 'object' && error !== null && 'code' in error
            ? String((error as { code?: unknown }).code || '')
            : '';
        if (
          code === 'auth/popup-closed-by-user' ||
          code === 'auth/cancelled-popup-request'
        ) {
          return { user: null, cancelled: true };
        }
        let msg = 'Google সাইন-ইন সম্পন্ন করা যায়নি।';
        if (code === 'auth/popup-blocked') {
          msg = 'ব্রাউজার পপ-আপ ব্লক করেছে। পপ-আপ অনুমতি দিন অথবা সরাসরি ইমেইল বাটনে ক্লিক করুন।';
        } else if (code === 'auth/unauthorized-domain') {
          msg = `এই ডোমেইনটি (${window.location.hostname}) Firebase Auth-এ অনুমোদিত নয়।`;
        } else if (code === 'auth/network-request-failed') {
          msg = 'ইন্টারনেট বা Google অথ সার্ভারে সংযোগ করা যায়নি। নেটওয়ার্ক চেক করে পুনরায় চেষ্টা করুন।';
        } else if (code === 'auth/operation-not-allowed') {
          msg = 'এই প্রজেক্টে Google সাইন-ইন সক্রিয় নেই।';
        } else if (error instanceof Error && error.message) {
          msg = error.message;
        }
        setAuthError(msg);
        return { user: null, error: msg };
      } finally {
        setAuthBusy(false);
      }
    },
    []
  );

  const signInWithGoogle = useCallback(async (): Promise<User | null> => {
    const res = await signInWithGoogleResult();
    return res.user;
  }, [signInWithGoogleResult]);

  const signInWithEmail = useCallback(
    async (
      email: string,
      password: string
    ): Promise<{ user: User | null; error?: string }> => {
      setAuthBusy(true);
      setAuthError(null);
      try {
        const result = await signInWithEmailAndPassword(auth, email.trim(), password);
        return { user: result.user };
      } catch (error) {
        const code =
          typeof error === 'object' && error !== null && 'code' in error
            ? String((error as { code?: unknown }).code || '')
            : '';
        let msg = 'ইমেইল বা পাসওয়ার্ড দিয়ে লগইন করা যায়নি।';
        if (
          code === 'auth/invalid-credential' ||
          code === 'auth/wrong-password' ||
          code === 'auth/user-not-found'
        ) {
          msg =
            'ইমেইল বা পাসওয়ার্ড সঠিক নয়। পাসওয়ার্ড ভুলে গেলে "পাসওয়ার্ড রিসেট" বাটন ব্যবহার করুন অথবা Google দিয়ে লগইন করুন।';
        } else if (code === 'auth/invalid-email') {
          msg = 'সঠিক ইমেইল ঠিকানা দিন।';
        } else if (code === 'auth/too-many-requests') {
          msg = 'অতিরিক্ত চেষ্টা হয়েছে। কিছুক্ষণ পরে চেষ্টা করুন অথবা পাসওয়ার্ড রিসেট করুন।';
        } else if (code === 'auth/operation-not-allowed') {
          msg =
            'ইমেইল/পাসওয়ার্ড লগইন এই প্রজেক্টে সক্রিয় নেই। অনুগ্রহ করে "Google দিয়ে লগইন করুন" বাটন ব্যবহার করুন।';
        } else if (code === 'auth/user-disabled') {
          msg = 'এই অ্যাকাউন্টটি সাময়িকভাবে নিষ্ক্রিয় করা হয়েছে।';
        }
        setAuthError(msg);
        return { user: null, error: msg };
      } finally {
        setAuthBusy(false);
      }
    },
    []
  );

  const sendPasswordReset = useCallback(
    async (email: string): Promise<{ ok: boolean; message: string }> => {
      const cleanEmail = email.trim();
      if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        return { ok: false, message: 'সঠিক ইমেইল ঠিকানা দিন।' };
      }
      setAuthBusy(true);
      setAuthError(null);
      try {
        await sendPasswordResetEmail(auth, cleanEmail);
        return {
          ok: true,
          message: `${cleanEmail} ঠিকানায় পাসওয়ার্ড রিসেট লিংক পাঠানো হয়েছে। ইনবক্স ও স্প্যাম ফোল্ডার চেক করুন।`,
        };
      } catch (error) {
        const code =
          typeof error === 'object' && error !== null && 'code' in error
            ? String((error as { code?: unknown }).code || '')
            : '';
        let msg = 'পাসওয়ার্ড রিসেট ইমেইল পাঠানো যায়নি।';
        if (code === 'auth/invalid-email') {
          msg = 'সঠিক ইমেইল ঠিকানা দিন।';
        } else if (code === 'auth/user-not-found') {
          msg = 'এই ইমেইলে কোনো নিবন্ধিত অ্যাকাউন্ট পাওয়া যায়নি। প্রথমবার হলে Google দিয়ে লগইন করুন।';
        } else if (code === 'auth/too-many-requests') {
          msg = 'অতিরিক্ত অনুরোধ পাঠানো হয়েছে। কয়েক মিনিট পরে আবার চেষ্টা করুন।';
        } else if (code === 'auth/operation-not-allowed') {
          msg = 'এই প্রজেক্টে ইমেইল পাসওয়ার্ড রিসেট সক্রিয় নেই। Google দিয়ে লগইন করুন।';
        }
        return { ok: false, message: msg };
      } finally {
        setAuthBusy(false);
      }
    },
    []
  );

  const signOutUser = useCallback(async (): Promise<void> => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signOut(auth);
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const refreshConnection = useCallback(async (): Promise<ConnectionCheckStatus> => {
    setConnectionStatus('checking');
    const status = await recheckConnection();
    setConnectionStatus(status);
    return status;
  }, []);

  return (
    <FirebaseContext.Provider
      value={{
        user,
        authReady,
        isAdmin,
        adminRole,
        authBusy,
        authError,
        connectionStatus,
        projectId: FIREBASE_CONFIG.projectId,
        databaseId: FIREBASE_CONFIG.firestoreDatabaseId,
        signInWithGoogle,
        signInWithGoogleResult,
        signInWithEmail,
        sendPasswordReset,
        signOutUser,
        refreshConnection,
      }}
    >
      {children}
    </FirebaseContext.Provider>
  );
}

export function useFirebase(): FirebaseContextValue {
  const ctx = useContext(FirebaseContext);
  if (!ctx) {
    throw new Error('useFirebase must be used inside FirebaseProvider');
  }
  return ctx;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class FirebaseErrorBoundary extends Component<
  { children: ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'একটি অপ্রত্যাশিত ত্রুটি ঘটেছে।',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Portal ErrorBoundary:', error, info.componentStack);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-[var(--paper)]">
        <div className="max-w-md w-full bg-white rounded-2xl border border-[var(--line)] p-6 shadow-sm text-center grid gap-4">
          <div className="w-12 h-12 mx-auto rounded-full bg-rose-50 text-rose-600 flex items-center justify-center text-2xl">
            <i className="bi bi-exclamation-triangle-fill" aria-hidden="true"></i>
          </div>
          <h2 className="text-lg font-extrabold text-[var(--ink)]">
            পেজ লোড করতে সমস্যা হয়েছে
          </h2>
          <p className="text-sm text-[var(--muted)] break-words">
            {this.state.message.slice(0, 260)}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--green-900)] text-white font-bold text-sm cursor-pointer"
          >
            <i className="bi bi-arrow-clockwise" aria-hidden="true"></i>
            পুনরায় চেষ্টা করুন
          </button>
        </div>
      </div>
    );
  }
}
