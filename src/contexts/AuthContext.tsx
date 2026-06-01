import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

export type Profile = {
  id: string;
  nickname: string;
  avatar_url: string | null;
  wins: number;
  losses: number;
  ties: number;
  phone: string | null;
  elo: number;
  theme_color: string | null;
};

// Apply a user-chosen primary color (HSL string like "142 72% 32%") to the global CSS vars.
export function applyThemeColor(hsl: string | null) {
  const root = document.documentElement;
  const fallback = "142 72% 32%";
  const value = hsl && /^\d+\s+\d+%\s+\d+%$/.test(hsl) ? hsl : fallback;
  root.style.setProperty("--primary", value);
  root.style.setProperty("--ring", value);
  // Derive a slightly lighter glow
  const m = value.match(/^(\d+)\s+(\d+)%\s+(\d+)%$/);
  if (m) {
    const h = m[1];
    const s = m[2];
    const l = Math.min(75, parseInt(m[3], 10) + 12);
    root.style.setProperty("--primary-glow", `${h} ${s}% ${l}%`);
    root.style.setProperty("--gradient-pitch", `linear-gradient(135deg, hsl(${h} ${s}% ${Math.max(15, parseInt(m[3], 10) - 4)}%), hsl(${h} ${s}% ${l}%))`);
  }
}

type AuthContextValue = {
  user: User | null;
  session: Session | null;
  profile: Profile | null;
  loading: boolean;
  signInWithGoogle: () => Promise<void>;
  signInWithApple: () => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  const loadProfile = async (uid: string) => {
    const { data } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", uid)
      .maybeSingle();
    const p = (data as Profile) ?? null;
    setProfile(p);
    applyThemeColor(p?.theme_color ?? null);
  };

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => {
      setSession(s);
      setUser(s?.user ?? null);
      if (s?.user) {
        setTimeout(() => loadProfile(s.user.id), 0);
      } else {
        setProfile(null);
      }
    });

    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setUser(data.session?.user ?? null);
      if (data.session?.user) loadProfile(data.session.user.id);
      setLoading(false);
    });

    return () => sub.subscription.unsubscribe();
  }, []);

  const signInWithGoogle = async () => {
    await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth` },
    });
  };
  const signInWithApple = async () => {
    await supabase.auth.signInWithOAuth({
      provider: "apple",
      options: { redirectTo: `${window.location.origin}/auth` },
    });
  };
  const signOut = async () => {
    await supabase.auth.signOut();
  };
  const refreshProfile = async () => {
    if (user) await loadProfile(user.id);
  };

  return (
    <AuthContext.Provider
      value={{ user, session, profile, loading, signInWithGoogle, signInWithApple, signOut, refreshProfile }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
