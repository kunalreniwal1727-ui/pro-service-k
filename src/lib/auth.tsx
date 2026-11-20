// Auth context backed by Supabase.
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { Session, User } from "@supabase/supabase-js";
import type { Profile } from "./types";

export type ProStatus = "none" | "pending" | "approved" | "rejected" | "resubmit";

interface AuthState {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  isAdmin: boolean;
  proStatus: ProStatus;
  proRejectedReason: string | null;
  loading: boolean;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthCtx = createContext<AuthState | null>(null);
export const OWNER_EMAIL = "kunal17@gmail.com";

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [proStatus, setProStatus] = useState<ProStatus>("none");
  const [proRejectedReason, setProRejectedReason] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const loadProfile = async (user: User) => {
    try {
      const [{ data: prof }, { data: roles }, { data: pro }] = await Promise.all([
        supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
        supabase.from("user_roles").select("role").eq("user_id", user.id),
        supabase
          .from("professionals")
          .select("verification_status, rejected_reason")
          .eq("user_id", user.id)
          .maybeSingle(),
      ]);
      const roleList = ((roles as { role: string }[] | null) ?? []).map((r) => r.role);
      const ownerEmailMatches = user.email?.toLowerCase() === OWNER_EMAIL;

      setProfile((prof as Profile | null) ?? null);
      setIsAdmin(ownerEmailMatches && roleList.includes("super_admin"));
      const p = pro as { verification_status: ProStatus; rejected_reason: string | null } | null;
      setProStatus(p?.verification_status ?? "none");
      setProRejectedReason(p?.rejected_reason ?? null);
    } catch (error) {
      console.error("Failed to load auth profile", error);
      setProfile(null);
      setIsAdmin(false);
      setProStatus("none");
      setProRejectedReason(null);
    }
  };

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      if (s?.user) {
        setLoading(true);
        setTimeout(() => {
          loadProfile(s.user).finally(() => setLoading(false));
        }, 0);
      } else {
        setProfile(null);
        setIsAdmin(false);
        setProStatus("none");
        setProRejectedReason(null);
        setLoading(false);
      }
    });

    supabase.auth.getSession().then(async ({ data: { session: s } }) => {
      setSession(s);
      if (s?.user) await loadProfile(s.user);
      setLoading(false);
    });

    return () => sub.subscription.unsubscribe();
  }, []);

  const signOut = async () => {
    await supabase.auth.signOut();
  };

  const refreshProfile = async () => {
    if (session?.user) await loadProfile(session.user);
  };

  return (
    <AuthCtx.Provider
      value={{
        session,
        user: session?.user ?? null,
        profile,
        isAdmin,
        proStatus,
        proRejectedReason,
        loading,
        signOut,
        refreshProfile,
      }}
    >
      {children}
    </AuthCtx.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthCtx);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
