"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import type { Session, User } from "@supabase/supabase-js";
import { createClient, isSupabaseConfigured } from "@/lib/supabase";
import { signInWithGoogle as authSignIn, signOut as authSignOut } from "@/services/authService";
import { fetchProfile, upsertProfileFromAuth } from "@/services/profileService";
import { fetchUserCompany } from "@/services/companyService";
import type { AuthContextValue, CompanyMember, Profile } from "@/types/auth";
import type { Company } from "@/types/company";

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [company, setCompany] = useState<Company | null>(null);
  const [membership, setMembership] = useState<CompanyMember | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshProfile = useCallback(async () => {
    if (!user) {
      setProfile(null);
      return;
    }
    const data = await fetchProfile(user.id);
    setProfile(data);
  }, [user]);

  const refreshCompany = useCallback(async () => {
    if (!user) {
      setCompany(null);
      setMembership(null);
      return;
    }
    const data = await fetchUserCompany(user.id);
    setCompany(data.company);
    setMembership(data.membership);
  }, [user]);

  useEffect(() => {
    if (!isSupabaseConfigured()) {
      setLoading(false);
      return;
    }

    const supabase = createClient();
    let mounted = true;
    let settled = false;
    let authGeneration = 0;
    let currentUserId: string | null = null;

    const finishLoading = () => {
      if (!mounted || settled) return;
      settled = true;
      setLoading(false);
    };

    // Never leave routes stuck on the auth loading screen
    const safetyTimer = window.setTimeout(finishLoading, 8000);

    const clearBadSession = async () => {
      try {
        await supabase.auth.signOut({ scope: "local" });
      } catch {
        /* ignore */
      }
      if (!mounted) return;
      setSession(null);
      setUser(null);
      setProfile(null);
      setCompany(null);
      setMembership(null);
    };

    const loadUserData = async (currentUser: User, generation: number) => {
      try {
        let profileData = await fetchProfile(currentUser.id);
        if (!profileData) {
          profileData = await upsertProfileFromAuth(currentUser);
        }
        if (!mounted || generation !== authGeneration) return;
        setProfile(profileData);

        if (profileData?.onboarding_completed) {
          const companyData = await fetchUserCompany(currentUser.id);
          if (!mounted || generation !== authGeneration) return;
          setCompany(companyData.company);
          setMembership(companyData.membership);
        }
      } catch (err) {
        if (process.env.NODE_ENV === "development") console.error("[AuthProvider]", err);
      }
    };

    supabase.auth
      .getSession()
      .then(async ({ data: { session: initialSession }, error }) => {
        if (!mounted || authGeneration !== 0) return;
        if (error) {
          if (process.env.NODE_ENV === "development") {
            console.warn("[AuthProvider] getSession error:", error.message);
          }
          await clearBadSession();
          finishLoading();
          return;
        }
        setSession(initialSession);
        setUser(initialSession?.user ?? null);
        currentUserId = initialSession?.user?.id ?? null;
        if (initialSession?.user) {
          await loadUserData(initialSession.user, authGeneration);
        }
        finishLoading();
      })
      .catch(async (err) => {
        if (!mounted || authGeneration !== 0) return;
        if (process.env.NODE_ENV === "development") {
          console.warn("[AuthProvider] getSession failed:", err);
        }
        await clearBadSession();
        finishLoading();
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, newSession) => {
      if (!mounted || event === "INITIAL_SESSION") return;
      // The Supabase auth listener must return synchronously; calling Supabase
      // APIs while its auth lock is held can stall the session.
      const nextUser = newSession?.user ?? null;
      const previousUserId = currentUserId;
      currentUserId = nextUser?.id ?? null;
      setSession(newSession);
      setUser(nextUser);
      if (previousUserId === currentUserId && nextUser) return;
      const generation = ++authGeneration;
      setProfile(null);
      setCompany(null);
      setMembership(null);
      if (!nextUser) { finishLoading(); return; }
      window.setTimeout(() => {
        if (!mounted || generation !== authGeneration) return;
        void loadUserData(nextUser, generation).finally(finishLoading);
      }, 0);
    });

    return () => {
      mounted = false;
      window.clearTimeout(safetyTimer);
      subscription.unsubscribe();
    };
  }, []);

  const signInWithGoogle = useCallback(async (redirectTo?: string) => {
    await authSignIn(redirectTo);
  }, []);

  const signOut = useCallback(async () => {
    await authSignOut();
    setUser(null);
    setSession(null);
    setProfile(null);
    setCompany(null);
    setMembership(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      session,
      profile,
      company,
      membership,
      loading,
      signInWithGoogle,
      signOut,
      refreshProfile,
      refreshCompany,
    }),
    [user, session, profile, company, membership, loading, signInWithGoogle, signOut, refreshProfile, refreshCompany]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
