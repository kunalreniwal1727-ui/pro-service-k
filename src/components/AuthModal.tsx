import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Eye, EyeOff, Sparkles, ArrowLeft, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { z } from "zod";
import { lovable } from "@/integrations/lovable";
import { GoogleSignInButton } from "./GoogleSignInButton";

type Mode = "login" | "signup" | "otp" | "forgot";

const emailSchema = z.string().trim().email("Enter a valid email").max(255);
const pwSchema = z.string().min(8, "Password must be at least 8 characters").max(72);
const nameSchema = z.string().trim().min(2, "Name is too short").max(80);

export function AuthModal({
  open,
  onOpenChange,
  onSuccess,
  adminOnly = false,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onSuccess?: () => void;
  adminOnly?: boolean;
}) {
  const [mode, setMode] = useState<Mode>("login");
  const [showPw, setShowPw] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [otp, setOtp] = useState("");
  const [loading, setLoading] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [remember, setRemember] = useState(true);
  const [emailError, setEmailError] = useState("");
  const [sendingEmail, setSendingEmail] = useState(false);
  const emailRequestPending = useRef(false);
  const googleRequestPending = useRef(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  const showEmailError = (error: unknown) => {
    const message = error instanceof Error ? error.message : "Unable to send verification email. Please try again.";
    setEmailError(message);
    toast.error(message);
  };

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const t = setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [secondsLeft]);

  const reset = () => {
    setName(""); setEmail(""); setPw(""); setOtp("");
    setEmailError("");
    setMode("login"); setLoading(false);
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    const n = nameSchema.safeParse(name);
    const em = emailSchema.safeParse(email);
    const p = pwSchema.safeParse(pw);
    if (!n.success) return toast.error(n.error.issues[0].message);
    if (!em.success) return toast.error(em.error.issues[0].message);
    if (!p.success) return toast.error(p.error.issues[0].message);

    if (emailRequestPending.current) return;
    emailRequestPending.current = true;
    setLoading(true);
    setEmailError("");
    try {
      const { data, error } = await supabase.auth.signUp({
        email: em.data,
        password: p.data,
        options: {
          emailRedirectTo: window.location.origin,
          data: { name: n.data },
        },
      });
      if (error) throw error;
      setEmail(em.data);
      if (data.session) {
        onSuccess?.();
        onOpenChange(false);
        reset();
        return;
      }
      setMode("otp");
      setSecondsLeft(60);
      // Auth deliberately masks existing accounts. An accepted request is not
      // evidence that another email was sent for an already verified account.
      if (!data.user || data.user.identities?.length === 0) {
        toast.info("Request accepted. If your account needs verification, check your inbox and spam folder; otherwise sign in.");
      } else {
        toast.info("Verification requested. Check your inbox and spam folder; email delivery may take a few minutes.");
      }
    } catch (error) {
      showEmailError(error);
    } finally {
      emailRequestPending.current = false;
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (otp.length !== 6) return toast.error("Enter the 6-digit code");
    setLoading(true);
    const { error } = await supabase.auth.verifyOtp({
      email,
      token: otp,
      type: "signup",
    });
    setLoading(false);
    if (error) return toast.error(error.message);
    toast.success("Welcome to ProService 🎉");
    onSuccess?.();
    onOpenChange(false);
    reset();
  };

  const handleResend = async () => {
    if (secondsLeft > 0 || emailRequestPending.current || loading) return;
    emailRequestPending.current = true;
    setSendingEmail(true);
    setEmailError("");
    try {
      const { error } = await supabase.auth.resend({
        type: "signup", email: email.trim(),
        options: { emailRedirectTo: window.location.origin },
      });
      if (error) throw error;
      setSecondsLeft(60);
      toast.info("Verification requested. If this account still needs verification, check your inbox and spam folder.");
    } catch (error) {
      showEmailError(error);
    } finally {
      emailRequestPending.current = false;
      setSendingEmail(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const em = emailSchema.safeParse(email);
    if (!em.success) return toast.error(em.error.issues[0].message);
    if (!pw) return toast.error("Enter your password");
    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({
      email: em.data,
      password: pw,
    });
    setLoading(false);
    if (error) return toast.error(error.message);
    toast.success("Welcome back!");
    onSuccess?.();
    onOpenChange(false);
    reset();
  };

  const handleGoogleLogin = async () => {
    if (googleRequestPending.current || loading) return;
    googleRequestPending.current = true;
    setGoogleLoading(true);
    setEmailError("");
    try {
      const result = await lovable.auth.signInWithOAuth("google", {
        redirect_uri: window.location.origin,
      });
      if (result.error) throw result.error;
      if (result.redirected) return;
      const { data, error } = await supabase.auth.getUser();
      if (error) throw error;
      if (!data.user) throw new Error("Google sign-in could not be completed. Please try again.");
      toast.success("Welcome to ProService!");
      onSuccess?.();
      onOpenChange(false);
      reset();
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to sign in with Google. Please try again.";
      setEmailError(message);
      toast.error(message);
    } finally {
      googleRequestPending.current = false;
      setGoogleLoading(false);
    }
  };

  const handleAdminPasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedEmail = emailSchema.safeParse(email);
    if (!parsedEmail.success) return toast.error(parsedEmail.error.issues[0].message);

    setLoading(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(parsedEmail.data, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) {
        toast.error("Unable to send a reset link right now. Please try again later.");
        return;
      }
      toast.success("If the Admin account is registered, a reset link has been sent.");
    } catch {
      toast.error("Unable to send a reset link right now. Please try again later.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { onOpenChange(v); if (!v) reset(); }}>
      <DialogContent className="sm:max-w-md rounded-lg p-0 overflow-hidden border-border">
        <div className="bg-sage text-foreground px-7 py-8 text-left relative">
          {mode === "otp" && (
            <Button variant="ghost"
              onClick={() => setMode("signup")}
              className="absolute left-4 top-4 w-8 h-8 grid place-items-center bg-secondary rounded-full hover:bg-secondary"
            >
              <ArrowLeft className="w-4 h-4" />
            </Button>
          )}
          <div className="w-11 h-11 grid place-items-center bg-surface text-primary rounded-lg mb-4">
            {mode === "otp" || mode === "forgot" ? <CheckCircle2 className="w-5 h-5" /> : <Sparkles className="w-5 h-5" />}
          </div>
          <DialogHeader>
            <DialogTitle className="text-2xl font-bold text-foreground">
              {mode === "forgot"
                ? "Reset Admin password"
                : mode === "login"
                  ? adminOnly ? "Admin sign in" : "Welcome back"
                  : mode === "signup" ? "Join ProService" : "Verify your email"}
            </DialogTitle>
            <DialogDescription className="text-muted-foreground">
              {mode === "forgot"
                ? "A secure reset link will be sent to the existing Admin email."
                : mode === "login"
                  ? adminOnly ? "Sign in to the owner portal" : "Sign in to continue"
                  : mode === "signup"
                    ? "Create your account in seconds"
                    : `Check ${email} for your verification code`}
            </DialogDescription>
          </DialogHeader>
        </div>

        <div className="p-7">
          {(mode === "login" || mode === "signup") && !adminOnly && (
            <div className="mb-4">
              <GoogleSignInButton disabled={loading || googleLoading} onClick={() => { void handleGoogleLogin(); }} />
              {googleLoading && <p role="status" className="mt-2 text-center text-xs text-muted-foreground">Connecting to Google…</p>}
              <div className="mt-4 flex items-center gap-3 text-xs text-muted-foreground"><span className="h-px flex-1 bg-border" />or<span className="h-px flex-1 bg-border" /></div>
            </div>
          )}
          {emailError && (
            <p role="alert" className="mb-4 text-sm text-destructive break-words">{emailError}</p>
          )}
          {mode === "forgot" ? (
            <form onSubmit={handleAdminPasswordReset} className="space-y-4">
              <p className="text-sm text-muted-foreground text-center">
                The reset link can only update an account with the Admin owner role.
              </p>
              <Button
                type="submit"
                disabled={loading}
                className="w-full h-11 rounded-lg bg-primary text-primary-foreground"
              >
                {loading ? "Sending…" : "Send reset link"}
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => setMode("login")}
                className="w-full"
              >
                Back to Admin sign in
              </Button>
            </form>
          ) : mode === "otp" ? (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <Input
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="• • • • • •"
                inputMode="numeric"
                className="rounded-lg h-14 text-center text-2xl tracking-normal font-bold"
                autoFocus
              />
              <Button
                type="submit"
                disabled={loading || sendingEmail || otp.length !== 6}
                className="w-full h-11 rounded-lg bg-primary text-primary-foreground"
              >
                {loading ? "Verifying…" : "Verify & continue"}
              </Button>
              <div className="text-center text-sm text-muted-foreground">
                {secondsLeft > 0 ? (
                  <>Resend code in <span className="font-semibold text-foreground">{secondsLeft}s</span></>
                ) : (
                  <Button variant="ghost" type="button" disabled={sendingEmail || loading} onClick={handleResend} className="text-primary font-medium">
                    {sendingEmail ? "Sending…" : "Resend code"}
                  </Button>
                )}
              </div>
            </form>
          ) : (
            <form onSubmit={mode === "signup" ? handleSignup : handleLogin} className="space-y-3">
              {mode === "signup" && (
                <div>
                  <Label htmlFor="auth-name" className="text-xs">Full name</Label>
                  <Input
                    id="auth-name" value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Jane Doe"
                    className="rounded-lg h-11 mt-1"
                  />
                </div>
              )}
              <div>
                <Label htmlFor="auth-email" className="text-xs">Email</Label>
                <Input
                  id="auth-email" type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@email.com"
                  className="rounded-lg h-11 mt-1"
                />
              </div>
              <div>
                <Label htmlFor="auth-password" className="text-xs">Password</Label>
                <div className="relative mt-1">
                  <Input
                    id="auth-password" type={showPw ? "text" : "password"}
                    value={pw}
                    onChange={(e) => setPw(e.target.value)}
                    placeholder="At least 8 characters"
                    className="rounded-lg h-11 pr-10"
                  />
                  <Button variant="ghost"
                    type="button"
                    onClick={() => setShowPw((s) => !s)}
                    aria-label={showPw ? "Hide password" : "Show password"} size="icon" className="absolute right-1 top-1/2 -translate-y-1/2 text-muted-foreground"
                  >
                    {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </Button>
                </div>
              </div>

              {mode === "login" && (
                <div className="flex items-center justify-between gap-3">
                  <label className="flex items-center gap-2 text-xs text-muted-foreground">
                    <input
                      type="checkbox"
                      checked={remember}
                      onChange={(e) => setRemember(e.target.checked)}
                      className="accent-primary"
                    />
                    Remember me
                  </label>
                  {adminOnly && (
                    <Button
                      type="button"
                      variant="link"
                      className="h-auto p-0 text-xs"
                      onClick={() => setMode("forgot")}
                    >
                      Forgot Password?
                    </Button>
                  )}
                </div>
              )}

              <Button
                type="submit"
                disabled={loading || googleLoading}
                className="w-full h-11 rounded-lg bg-primary text-primary-foreground hover:opacity-95 shadow-soft"
              >
                {loading ? "Please wait…" : mode === "login" ? "Sign in" : "Send verification code"}
              </Button>
            </form>
          )}

          {mode === "login" && adminOnly && (
            <p className="text-center text-sm mt-3">
              <Button asChild type="button" variant="link" className="h-auto p-0">
                <Link to="/admin-setup">One-time owner setup</Link>
              </Button>
            </p>
          )}

          {mode !== "otp" && mode !== "forgot" && !adminOnly && (
            <p className="text-center text-sm text-muted-foreground mt-4">
              {mode === "login" ? "New here?" : "Already have an account?"}{" "}
              <Button variant="ghost"
                className="text-primary font-medium"
                disabled={loading || googleLoading}
                onClick={() => setMode(mode === "login" ? "signup" : "login")}
              >
                {mode === "login" ? "Create account" : "Sign in"}
              </Button>
            </p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
