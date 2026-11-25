import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { useServerFn } from "@tanstack/react-start";
import { adminCleanPlatformData } from "@/lib/admin.functions";
import { ShieldCheck, AlertTriangle, Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/admin/settings")({
  component: SettingsPage,
  head: () => ({
    meta: [
      { title: "Platform Settings | ProService Admin" },
      { name: "description", content: "Manage owner-account settings and platform data controls for ProService." },
      { property: "og:title", content: "Platform Settings | ProService Admin" },
      { property: "og:description", content: "Manage owner-account settings and platform data controls for ProService." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

type CleanFlags = {
  delete_users: boolean;
  delete_professionals: boolean;
  delete_bookings: boolean;
  delete_reviews: boolean;
  delete_disputes: boolean;
  delete_messages: boolean;
};

const FLAG_LABELS: { key: keyof CleanFlags; label: string; desc: string }[] = [
  { key: "delete_users", label: "All users", desc: "Customer accounts (admins are protected)" },
  { key: "delete_professionals", label: "All professionals", desc: "Pro profiles & service packages" },
  { key: "delete_bookings", label: "All bookings", desc: "Bookings and OTP records" },
  { key: "delete_reviews", label: "All reviews", desc: "Customer ratings and feedback" },
  { key: "delete_disputes", label: "All reports", desc: "Disputes and timelines" },
  { key: "delete_messages", label: "All chats", desc: "Booking conversations" },
];

function SettingsPage() {
  const { profile, user } = useAuth();
  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold tracking-normal">Platform settings</h1>
        <p className="text-sm text-muted-foreground mt-1">Owner account, security session, and data cleanup.</p>
      </div>

      <div className="rounded-lg border border-border bg-surface p-6 space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="w-12 h-12 rounded-lg bg-primary grid place-items-center text-lg font-bold">
            {(profile?.name ?? "A").charAt(0).toUpperCase()}
          </div>
          <div>
            <p className="font-semibold">{profile?.name ?? "Admin"}</p>
            <p className="text-xs text-muted-foreground">{user?.email}</p>
          </div>
          <span className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-normalr text-primary bg-primary/15 border border-primary/20 px-2 py-1 rounded-md">
            <ShieldCheck className="w-3 h-3" />
            Platform Owner
          </span>
        </div>

        <div className="text-xs text-muted-foreground leading-relaxed border-t border-border pt-4">
          Admin access is bound to your verified account and database role. To rotate access,
          change your password from your account settings or update the role assignment in the
          backend.
        </div>
      </div>

      <OwnerCredentialSettings />
      <CleanDataPanel />
    </div>
  );
}

function OwnerCredentialSettings() {
  const { user } = useAuth();
  const [email, setEmail] = useState("");
  const [emailSaving, setEmailSaving] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordSaving, setPasswordSaving] = useState(false);

  const updateEmail = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextEmail = email.trim();
    if (!nextEmail || !/^\S+@\S+\.\S+$/.test(nextEmail)) {
      toast.error("Enter a valid email address.");
      return;
    }
    if (nextEmail.toLowerCase() === user?.email?.toLowerCase()) {
      toast.error("Enter an email address different from the current one.");
      return;
    }

    setEmailSaving(true);
    try {
      const { error } = await supabase.auth.updateUser(
        { email: nextEmail },
        { emailRedirectTo: window.location.origin },
      );
      if (error) {
        toast.error("Email change could not be started. Please try again.");
        return;
      }
      setEmail("");
      toast.success("Check both email inboxes to confirm the change.");
    } catch {
      toast.error("Email change could not be started. Please try again.");
    } finally {
      setEmailSaving(false);
    }
  };

  const updatePassword = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!currentPassword) {
      toast.error("Enter your current password.");
      return;
    }
    if (newPassword.length < 8 || newPassword.length > 72) {
      toast.error("Use a new password between 8 and 72 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("The new passwords do not match.");
      return;
    }

    setPasswordSaving(true);
    try {
      const { error } = await supabase.auth.updateUser({
        password: newPassword,
        current_password: currentPassword,
      });
      if (error) {
        toast.error("Password could not be changed. Check your current password and try again.");
        return;
      }
      toast.success("Admin password updated.");
    } catch {
      toast.error("Password could not be changed. Please try again.");
    } finally {
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordSaving(false);
    }
  };

  return (
    <section className="form-section space-y-6">
      <div>
        <h2 className="font-semibold text-foreground">Owner credentials</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Signed in as {user?.email ?? "Admin"}. Email changes require confirmation; password changes require your current password.
        </p>
      </div>

      <form onSubmit={updateEmail} className="space-y-3">
        <div className="space-y-2">
          <Label htmlFor="owner-email-change" className="text-muted-foreground">New email</Label>
          <Input
            id="owner-email-change"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
            maxLength={255}
          />
        </div>
        <Button type="submit" variant="outline" disabled={emailSaving}>
          {emailSaving ? "Sending confirmation…" : "Change email"}
        </Button>
      </form>

      <form onSubmit={updatePassword} className="space-y-3 border-t border-border pt-5">
        <div className="space-y-2">
          <Label htmlFor="owner-current-password" className="text-muted-foreground">Current password</Label>
          <Input
            id="owner-current-password"
            type="password"
            autoComplete="current-password"
            value={currentPassword}
            onChange={(event) => setCurrentPassword(event.target.value)}
            required
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="owner-new-password" className="text-muted-foreground">New password</Label>
          <Input
            id="owner-new-password"
            type="password"
            autoComplete="new-password"
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
            required
            minLength={8}
            maxLength={72}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="owner-confirm-password" className="text-muted-foreground">Confirm new password</Label>
          <Input
            id="owner-confirm-password"
            type="password"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            required
            minLength={8}
            maxLength={72}
          />
        </div>
        <Button type="submit" disabled={passwordSaving}>
          {passwordSaving ? "Updating password…" : "Change password"}
        </Button>
      </form>
    </section>
  );
}

function CleanDataPanel() {
  const cleanFn = useServerFn(adminCleanPlatformData);
  const [flags, setFlags] = useState<CleanFlags>({
    delete_users: false,
    delete_professionals: false,
    delete_bookings: true,
    delete_reviews: true,
    delete_disputes: true,
    delete_messages: true,
  });
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [running, setRunning] = useState(false);

  const anySelected = Object.values(flags).some(Boolean);

  const onConfirmed = async () => {
    setRunning(true);
    try {
      await cleanFn({ data: flags });
      toast.success("Platform data cleaned successfully");
      setConfirmOpen(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Clean failed");
    } finally {
      setRunning(false);
    }
  };

  return (
    <>
      <div className="rounded-lg border border-destructive/20 bg-destructive/5 p-6 space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-lg bg-destructive/15 text-destructive grid place-items-center">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="flex-1">
            <h2 className="font-semibold text-foreground">Clean Platform Data</h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Remove testing & demo data before launch. Super-admin accounts and platform settings are always preserved.
            </p>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-2">
          {FLAG_LABELS.map(({ key, label, desc }) => (
            <label
              key={key}
              className={`flex items-start gap-3 rounded-lg border p-3 cursor-pointer transition ${
                flags[key]
                  ? "border-destructive/40 bg-destructive/10"
                  : "border-border bg-secondary hover:bg-secondary"
              }`}
            >
              <input
                type="checkbox"
                checked={flags[key]}
                onChange={(e) => setFlags({ ...flags, [key]: e.target.checked })}
                className="mt-1 accent-destructive"
              />
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground">{label}</p>
                <p className="text-[11px] text-muted-foreground">{desc}</p>
              </div>
            </label>
          ))}
        </div>

        <Button variant="ghost"
          onClick={() => setConfirmOpen(true)}
          disabled={!anySelected}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 h-10 px-5 rounded-lg bg-destructive hover:bg-destructive disabled:bg-destructive/30 disabled:cursor-not-allowed text-sm font-semibold text-foreground transition"
        >
          <Trash2 className="w-4 h-4" />
          Delete selected data
        </Button>
      </div>

      {confirmOpen && (
        <ConfirmDeleteModal
          onCancel={() => !running && setConfirmOpen(false)}
          onConfirm={onConfirmed}
          running={running}
        />
      )}
    </>
  );
}

function ConfirmDeleteModal({
  onCancel,
  onConfirm,
  running,
}: {
  onCancel: () => void;
  onConfirm: () => void;
  running: boolean;
}) {
  const [secondsLeft, setSecondsLeft] = useState(10);
  useEffect(() => {
    const t = setInterval(() => setSecondsLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, []);
  const armed = secondsLeft === 0;

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-overlay backdrop-blur-sm p-4">
      <div className="max-w-md w-full rounded-lg border border-destructive/30 bg-surface p-6 shadow-2xl">
        <div className="w-12 h-12 rounded-lg bg-destructive/15 text-destructive grid place-items-center mb-4">
          <AlertTriangle className="w-6 h-6" />
        </div>
        <h3 className="text-lg font-bold text-foreground">Permanently delete platform data?</h3>
        <p className="text-sm text-muted-foreground mt-2 leading-relaxed">
          This action will permanently delete the selected platform data. This cannot be undone.
          Super-admin accounts and platform settings will be preserved.
        </p>
        <div className="mt-5 flex flex-col-reverse sm:flex-row gap-2 sm:justify-end">
          <Button variant="ghost"
            onClick={onCancel}
            disabled={running}
            className="h-10 px-4 rounded-lg border border-border bg-secondary hover:bg-secondary text-sm text-foreground disabled:opacity-50"
          >
            Cancel
          </Button>
          <Button variant="ghost"
            onClick={onConfirm}
            disabled={!armed || running}
            className="h-10 px-5 rounded-lg bg-destructive hover:bg-destructive disabled:bg-destructive/30 disabled:cursor-not-allowed text-sm font-semibold text-foreground inline-flex items-center justify-center gap-2"
          >
            {running ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" /> Deleting…
              </>
            ) : armed ? (
              <>
                <Trash2 className="w-4 h-4" /> Confirm deletion
              </>
            ) : (
              <>Confirm in {secondsLeft}s</>
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}
