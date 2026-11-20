import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

type RecoveryState = "checking" | "invalid" | "ready" | "complete";

export const Route = createFileRoute("/reset-password")({
  component: ResetAdminPassword,
  head: () => ({
    meta: [
      { title: "Reset Admin Password | ProService" },
      { name: "description", content: "Securely reset the existing ProService owner account password." },
      { property: "og:title", content: "Reset Admin Password | ProService" },
      { property: "og:description", content: "Securely reset the existing ProService owner account password." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function ResetAdminPassword() {
  const [state, setState] = useState<RecoveryState>("checking");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;

    const verifyRecoveryLink = async () => {
      const hash = window.location.hash.startsWith("#")
        ? window.location.hash.slice(1)
        : window.location.hash;
      const params = new URLSearchParams(hash);
      const clearRecoveryHash = () => {
        window.history.replaceState(
          window.history.state,
          "",
          `${window.location.pathname}${window.location.search}`,
        );
      };

      if (params.get("type") !== "recovery") {
        clearRecoveryHash();
        if (active) setState("invalid");
        return;
      }

      try {
        const { data: { user }, error } = await supabase.auth.getUser();
        clearRecoveryHash();
        if (!active) return;
        if (error || !user) {
          setState("invalid");
          return;
        }

        const { data: roles, error: rolesError } = await supabase
          .from("user_roles")
          .select("role")
          .eq("user_id", user.id);
        if (rolesError || !roles?.some((role) => role.role === "super_admin")) {
          setState("invalid");
          return;
        }

        setState("ready");
      } catch {
        clearRecoveryHash();
        if (active) setState("invalid");
      }
    };

    void verifyRecoveryLink();
    return () => {
      active = false;
    };
  }, []);

  const updatePassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (state !== "ready") return;
    if (password.length < 8 || password.length > 72) {
      toast.error("Use a password between 8 and 72 characters.");
      return;
    }
    if (password !== confirmPassword) {
      toast.error("The passwords do not match.");
      return;
    }

    setSaving(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) {
        toast.error("Unable to update the password. Please request a new reset link.");
        return;
      }
      await supabase.auth.signOut();
      setPassword("");
      setConfirmPassword("");
      setState("complete");
      toast.success("Admin password updated. Sign in with your new password.");
    } catch {
      toast.error("Unable to update the password. Please request a new reset link.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="max-w-md mx-auto px-6 py-20 w-full">
      <div className="rounded-2xl border border-border bg-card p-6 sm:p-8 shadow-soft">
        {state === "checking" ? (
          <div className="py-8 text-center" role="status">
            <h1 className="text-xl font-semibold">Checking reset link</h1>
            <p className="mt-2 text-sm text-muted-foreground">Please wait a moment.</p>
          </div>
        ) : state === "invalid" ? (
          <div className="py-6 text-center">
            <h1 className="text-xl font-semibold">Reset link unavailable</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              This link is invalid, expired, or was not issued for the Admin account.
            </p>
            <Button asChild className="mt-6">
              <Link to="/">Return to ProService</Link>
            </Button>
          </div>
        ) : state === "complete" ? (
          <div className="py-6 text-center">
            <h1 className="text-xl font-semibold">Password updated</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Sign in to the Admin portal with your new password.
            </p>
            <Button asChild className="mt-6">
              <Link to="/">Return to ProService</Link>
            </Button>
          </div>
        ) : (
          <>
            <h1 className="text-xl font-semibold text-center">Create a new Admin password</h1>
            <p className="mt-2 text-sm text-muted-foreground text-center">
              Choose a password between 8 and 72 characters.
            </p>
            <form onSubmit={updatePassword} className="mt-6 space-y-4">
              <div className="space-y-2">
                <Label htmlFor="admin-new-password">New password</Label>
                <Input
                  id="admin-new-password"
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                  minLength={8}
                  maxLength={72}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="admin-confirm-password">Confirm new password</Label>
                <Input
                  id="admin-confirm-password"
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  required
                  minLength={8}
                  maxLength={72}
                />
              </div>
              <Button type="submit" className="w-full" disabled={saving}>
                {saving ? "Updating…" : "Update password"}
              </Button>
            </form>
          </>
        )}
      </div>
    </section>
  );
}