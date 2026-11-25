// Auth context backed by Supabase.
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import type { Session, User } from "@supabase/supabase-js";
import type { Profile } from "./types";
import { googleProfileDefaults } from "./google-profile";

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

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const currentUserId = useRef<string | null>(null);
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
        supabase.rpc("get_my_professional_status"),
      ]);
      const roleList = ((roles as { role: string }[] | null) ?? []).map((r) => r.role);

      let accountProfile = (prof as Profile | null) ?? null;
      if (accountProfile) {
        const defaults = googleProfileDefaults(user, accountProfile);
        if (Object.keys(defaults).length > 0) {
          let update = supabase.from("profiles").update(defaults).eq("id", user.id).eq("name", accountProfile.name);
          update = accountProfile.avatar_url ? update.eq("avatar_url", accountProfile.avatar_url) : update.is("avatar_url", null);
          const { data: updated, error } = await update.select("*").maybeSingle();
          if (!error && updated) accountProfile = updated as Profile;
        }
      }
      if (currentUserId.current !== user.id) return;
      setProfile(accountProfile);
      setIsAdmin(roleList.includes("super_admin"));
      const p = pro && typeof pro === "object" && !Array.isArray(pro) ? pro : null;
      const status = p && typeof p["verification_status"] === "string" ? p["verification_status"] : "none";
      setProStatus(["none", "pending", "approved", "rejected", "resubmit"].includes(status) ? status as ProStatus : "none");
      setProRejectedReason(p && typeof p["rejected_reason"] === "string" ? p["rejected_reason"] : null);
    } catch (error) {
      if (currentUserId.current !== user.id) return;
      console.error("Failed to load auth profile", error);
      setProfile(null);
      setIsAdmin(false);
      setProStatus("none");
      setProRejectedReason(null);
    }
  };

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      currentUserId.current = s?.user.id ?? null;
      setSession(s);
      if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") {
        void router.invalidate();
        if (event !== "SIGNED_OUT") void queryClient.invalidateQueries();
      }
      if (event === "TOKEN_REFRESHED") return;
      if (s?.user) {
        setLoading(true);
        setTimeout(() => {
          loadProfile(s.user).finally(() => { if (currentUserId.current === s.user.id) setLoading(false); });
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
      currentUserId.current = s?.user.id ?? null;
      setSession(s);
      if (s?.user) await loadProfile(s.user);
      setLoading(false);
    });

    return () => sub.subscription.unsubscribe();
  }, []);

  const signOut = async () => {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    await router.navigate({ to: "/auth", replace: true });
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
