import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { ShieldCheck, Copy, Check, Loader2, KeyRound } from "lucide-react";

// ──────────── Customer-facing OTP card ────────────
export function CustomerOtpCard({ bookingId }: { bookingId: string }) {
  const [code, setCode] = useState<string | null>(null);
  const [verified, setVerified] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      const { data } = await supabase
        .from("booking_otps")
        .select("code, verified_at")
        .eq("booking_id", bookingId)
        .maybeSingle();
      if (!mounted || !data) return;
      setCode(data.code);
      setVerified(!!data.verified_at);
    };
    load();
    const ch = supabase
      .channel(`otp-${bookingId}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "booking_otps", filter: `booking_id=eq.${bookingId}` },
        (payload) => {
          const next = payload.new as { code: string; verified_at: string | null };
          setCode(next.code);
          setVerified(!!next.verified_at);
          if (next.verified_at) toast.success("Professional verified successfully ✓");
        }
      )
      .subscribe();
    return () => {
      mounted = false;
      supabase.removeChannel(ch);
    };
  }, [bookingId]);

  if (!code) return null;

  const copy = async () => {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div
      className={`relative overflow-hidden rounded-2xl p-5 border-2 ${
        verified
          ? "border-success/40 bg-success/5"
          : "border-primary/30 bg-gradient-to-br from-primary/10 via-primary/5 to-background"
      }`}
    >
      <div className="absolute inset-0 opacity-30 pointer-events-none">
        <div className="absolute -top-10 -right-10 w-40 h-40 rounded-full bg-primary/20 blur-3xl" />
      </div>
      <div className="relative space-y-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className={`w-4 h-4 ${verified ? "text-success" : "text-primary"}`} />
          <p className="text-[10px] uppercase tracking-wide font-bold">
            {verified ? "Verified" : "Service verification code"}
          </p>
        </div>

        <div className="flex items-center justify-center gap-2">
          {code.split("").map((d, i) => (
            <div
              key={i}
              className="w-10 h-12 sm:w-12 sm:h-14 rounded-xl bg-card border border-border grid place-items-center font-mono text-2xl sm:text-3xl font-extrabold text-foreground shadow-soft"
            >
              {d}
            </div>
          ))}
        </div>

        {verified ? (
          <p className="text-xs text-center text-success font-semibold">
            ✓ Professional verified — service started
          </p>
        ) : (
          <>
            <p className="text-[11px] text-center text-muted-foreground">
              Share this code with your professional <span className="font-semibold">only after they arrive</span>.
            </p>
            <Button onClick={copy} variant="outline" size="sm" className="w-full rounded-xl">
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? "Copied" : "Copy code"}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}

// ──────────── Pro-facing OTP verification modal ────────────
export function ProOtpModal({
  open,
  onOpenChange,
  bookingId,
  onVerified,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  bookingId: string;
  onVerified: () => void;
}) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) { setCode(""); setError(null); }
  }, [open]);

  const verify = async () => {
    if (code.length !== 6) return;
    setBusy(true); setError(null);
    const { data, error: rpcErr } = await supabase.rpc("verify_booking_otp", {
      _booking_id: bookingId,
      _code: code,
    });
    setBusy(false);
    if (rpcErr) { setError(rpcErr.message); return; }
    const res = data as { ok: boolean; error?: string; attempts_left?: number };
    if (res.ok) {
      toast.success("OTP verified — service started");
      onVerified();
      onOpenChange(false);
    } else {
      setError(res.error + (res.attempts_left != null ? ` (${res.attempts_left} left)` : ""));
      setCode("");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm rounded-3xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-primary" /> Enter customer OTP
          </DialogTitle>
          <DialogDescription className="text-xs">
            Ask the customer for their 6-digit verification code to officially start the service.
          </DialogDescription>
        </DialogHeader>

        <div className="flex justify-center py-3">
          <InputOTP maxLength={6} value={code} onChange={setCode}>
            <InputOTPGroup>
              {[0,1,2,3,4,5].map((i) => (
                <InputOTPSlot key={i} index={i} className="w-11 h-12 text-lg font-bold" />
              ))}
            </InputOTPGroup>
          </InputOTP>
        </div>

        {error && (
          <p className="text-xs text-destructive text-center font-medium">{error}</p>
        )}

        <Button
          onClick={verify}
          disabled={busy || code.length !== 6}
          className="w-full h-11 rounded-xl bg-gradient-primary"
        >
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
          Verify & start service
        </Button>
      </DialogContent>
    </Dialog>
  );
}
