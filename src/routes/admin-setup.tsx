import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { completeOwnerSetup, getOwnerSetupStatus } from "@/lib/admin.functions";
import { toast } from "sonner";
import { z } from "zod";

const emailSchema = z.string().trim().email("Enter a valid email").max(255);
const passwordSchema = z.string().min(8, "Password must be at least 8 characters").max(72);

export const Route = createFileRoute("/admin-setup")({
  loader: () => getOwnerSetupStatus(),
  component: AdminOwnerSetup,
  head: () => ({
    meta: [
      { title: "One-Time Admin Setup | ProService" },
      { name: "description", content: "Set up the verified ProService Admin owner account once." },
      { property: "og:title", content: "One-Time Admin Setup | ProService" },
      { property: "og:description", content: "Set up the verified ProService Admin owner account once." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function AdminOwnerSetup() {
  const setupStatus = Route.useLoaderData();
  const { user, refreshProfile } = useAuth();
  const navigate = useNavigate();
  const completeSetup = useServerFn(completeOwnerSetup);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const timer = setTimeout(() => setSecondsLeft((seconds) => seconds - 1), 1000);
    return () => clearTimeout(timer);
  }, [secondsLeft]);

  const finishSetup = async () => {
    try {
      await completeSetup();
      await refreshProfile();
      toast.success("Admin owner setup is complete.");
      await navigate({ to: "/admin", replace: true });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Owner setup could not be completed.");
    }
  };

  const startSetup = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsedEmail = emailSchema.safeParse(email);
    const parsedPassword = passwordSchema.safeParse(password);
    if (!parsedEmail.success) return toast.error(parsedEmail.error.issues[0].message);
    if (!parsedPassword.success) return toast.error(parsedPassword.error.issues[0].message);
    if (password !== confirmPassword) return toast.error("The passwords do not match.");

    setBusy(true);
    try {
      const { data, error } = await supabase.auth.signUp({
        email: parsedEmail.data,
        password: parsedPassword.data,
        options: {
          emailRedirectTo: `${window.location.origin}/admin-setup`,
          data: { name: "ProService Owner" },
        },
      });
      if (error) {
        toast.error("Could not create the owner account. Check the email or sign in with the existing account.");
        return;
      }

      setEmail(parsedEmail.data);
      setPassword("");
      setConfirmPassword("");
      if (data.session) {
        await finishSetup();
        return;
      }

      setVerifying(true);
      setSecondsLeft(60);
      toast.success("A verification code was sent to the new email address.");
    } catch {
      toast.error("Could not start owner setup. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const verifyEmail = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (otp.length !== 6) return toast.error("Enter the 6-digit verification code.");

    setBusy(true);
    try {
      const { error } = await supabase.auth.verifyOtp({ email, token: otp, type: "signup" });
      if (error) {
        toast.error("That code could not be verified. Check it and try again.");
        return;
      }
      await finishSetup();
    } catch {
      toast.error("Could not verify the email. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const resendCode = async () => {
    if (secondsLeft > 0 || !email) return;
    const { error } = await supabase.auth.resend({ type: "signup", email });
    if (error) {
      toast.error("Could not resend the verification code.");
      return;
    }
    setSecondsLeft(60);
    toast.success("A new verification code was sent.");
  };

  const signOutAndSwitch = async () => {
    await supabase.auth.signOut();
    setEmail("");
    setOtp("");
    setVerifying(false);
  };

  return (
    <section className="max-w-md mx-auto px-6 py-20 w-full">
      <div className="rounded-2xl border border-border bg-card p-6 sm:p-8 shadow-soft">
        {setupStatus.complete ? (
          <div className="py-6 text-center">
            <h1 className="text-xl font-semibold">Owner setup is closed</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              The one-time Admin setup has already been completed.
            </p>
            <Button asChild className="mt-6">
              <Link to="/">Return to ProService</Link>
            </Button>
          </div>
        ) : !setupStatus.configured ? (
          <div className="py-6 text-center">
            <h1 className="text-xl font-semibold">Owner setup is unavailable</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              The project owner email must be configured securely before setup can begin.
            </p>
            <Button asChild className="mt-6">
              <Link to="/">Return to ProService</Link>
            </Button>
          </div>
        ) : user ? (
          <div className="space-y-5 text-center">
            <div>
              <h1 className="text-xl font-semibold">Complete Admin owner setup</h1>
              <p className="mt-2 text-sm text-muted-foreground">
                Confirm the verified email account below to take ownership once.
              </p>
            </div>
            <p className="text-sm font-medium break-all">{user.email}</p>
            <Button type="button" className="w-full" disabled={busy} onClick={finishSetup}>
              {busy ? "Completing setup…" : "Complete one-time setup"}
            </Button>
            <Button type="button" variant="ghost" className="w-full" onClick={signOutAndSwitch}>
              Switch account
            </Button>
          </div>
        ) : verifying ? (
          <>
            <h1 className="text-xl font-semibold text-center">Verify the new email</h1>
            <p className="mt-2 text-sm text-muted-foreground text-center break-all">
              Enter the 6-digit code sent to {email}.
            </p>
            <form onSubmit={verifyEmail} className="mt-6 space-y-4">
              <Input
                aria-label="Email verification code"
                value={otp}
                onChange={(event) => setOtp(event.target.value.replace(/\D/g, "").slice(0, 6))}
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="• • • • • •"
                className="h-14 text-center text-2xl tracking-[0.5em] font-bold"
              />
              <Button type="submit" className="w-full" disabled={busy || otp.length !== 6}>
                {busy ? "Verifying…" : "Verify and continue"}
              </Button>
              <div className="text-center text-sm text-muted-foreground">
                {secondsLeft > 0 ? (
                  <>Resend code in <span className="font-semibold text-foreground">{secondsLeft}s</span></>
                ) : (
                  <Button type="button" variant="link" onClick={resendCode}>
                    Resend verification code
                  </Button>
                )}
              </div>
            </form>
          </>
        ) : (
          <>
            <h1 className="text-xl font-semibold text-center">Set up the Admin owner account</h1>
            <p className="mt-2 text-sm text-muted-foreground text-center">
              Verify the new email before the existing owner role can be transferred.
            </p>
            <form onSubmit={startSetup} className="mt-6 space-y-4">
              <div className="space-y-2">
                <Label htmlFor="owner-email">New real email</Label>
                <Input
                  id="owner-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                  maxLength={255}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="owner-password">New password</Label>
                <Input
                  id="owner-password"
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
                <Label htmlFor="owner-confirm-password">Confirm new password</Label>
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
              <Button type="submit" className="w-full" disabled={busy}>
                {busy ? "Starting setup…" : "Create and verify owner account"}
              </Button>
            </form>
            <p className="mt-4 text-center text-xs text-muted-foreground">
              If the email already has an account, sign in first, then return here.
            </p>
          </>
        )}
      </div>
    </section>
  );
}