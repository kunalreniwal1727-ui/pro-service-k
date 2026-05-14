import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2, XCircle, Clock, MapPin, Phone, Navigation, PlayCircle,
  Flag, IndianRupee, User, MessageSquare, Star, ShieldCheck, Loader2, KeyRound,
  AlertTriangle, CreditCard, Wallet,
} from "lucide-react";
import {
  type Booking, type BookingStatus, BOOKING_STATUS_LABELS, ACTIVE_BOOKING_STATUSES,
  PAYMENT_STATUS_LABELS,
} from "@/lib/types";
import { BookingChat } from "./BookingChat";
import { CustomerOtpCard, ProOtpModal } from "./BookingOtp";
import { ReviewModal } from "./ReviewModal";
import { ReportModal } from "./ReportModal";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { createRemainingCheckout, markRemainingCash, confirmCashReceived } from "@/lib/payments.functions";

const STATUS_TONE: Record<BookingStatus, string> = {
  pending: "bg-amber-500/15 text-amber-600 border-amber-500/30",
  accepted: "bg-emerald-500/15 text-emerald-600 border-emerald-500/30",
  rejected: "bg-destructive/15 text-destructive border-destructive/30",
  confirmed: "bg-primary/15 text-primary border-primary/30",
  on_the_way: "bg-blue-500/15 text-blue-600 border-blue-500/30",
  arriving: "bg-indigo-500/15 text-indigo-600 border-indigo-500/30",
  reached: "bg-violet-500/15 text-violet-600 border-violet-500/30",
  started: "bg-fuchsia-500/15 text-fuchsia-600 border-fuchsia-500/30",
  in_progress: "bg-fuchsia-500/15 text-fuchsia-600 border-fuchsia-500/30",
  completed: "bg-success/15 text-success border-success/30",
  cancelled: "bg-muted text-muted-foreground border-border",
};

const PRO_PROGRESSION: Array<{ from: BookingStatus[]; next: BookingStatus; label: string; Icon: typeof Navigation; requiresOtp?: boolean }> = [
  { from: ["accepted", "confirmed"], next: "on_the_way", label: "Start trip / On the way", Icon: Navigation },
  { from: ["on_the_way"], next: "arriving", label: "Arriving soon", Icon: Clock },
  { from: ["arriving"], next: "reached", label: "Reached location", Icon: MapPin },
  { from: ["reached"], next: "started", label: "Verify OTP & start service", Icon: KeyRound, requiresOtp: true },
  { from: ["started", "in_progress"], next: "completed", label: "Mark completed", Icon: Flag },
];

function StatusBadge({ status }: { status: BookingStatus }) {
  return (
    <span
      className={`inline-flex items-center gap-1 text-[10px] uppercase font-bold tracking-wide px-2 py-1 rounded-full border ${STATUS_TONE[status]}`}
    >
      {(status === "on_the_way" || status === "arriving" || status === "started" || status === "in_progress") && (
        <span className="w-1.5 h-1.5 rounded-full bg-current animate-pulse" />
      )}
      {BOOKING_STATUS_LABELS[status]}
    </span>
  );
}

const bookingActionGroupClass = "flex w-full max-w-full min-w-0 flex-col gap-2 sm:flex-row sm:flex-wrap";
const bookingActionButtonClass = "w-full max-w-full min-w-0 flex-none sm:flex-1 sm:basis-auto h-auto min-h-11 rounded-xl px-3 py-2 text-xs sm:text-sm whitespace-normal text-center leading-tight";
const bookingIconButtonClass = "w-full max-w-full min-w-0 flex-none sm:w-11 sm:flex-none h-11 rounded-xl px-3 sm:px-0";

// ─────────────────────────────────────────────────────────────────
// PRO INCOMING BOOKING CARD
// ─────────────────────────────────────────────────────────────────
export function ProBookingCard({ booking, onChange }: { booking: Booking; onChange?: () => void }) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [otpOpen, setOtpOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reason, setReason] = useState("Busy");
  const [customNote, setCustomNote] = useState("");
  const [meId, setMeId] = useState<string>("");
  useEffect(() => { supabase.auth.getUser().then(({ data }) => setMeId(data.user?.id ?? "")); }, []);

  const setStatus = async (next: BookingStatus, extra: { rejection_reason?: string } = {}) => {
    setBusy(true);
    const { error } = await supabase
      .from("bookings")
      .update({ status: next, ...extra })
      .eq("id", booking.id);
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success(`Booking ${BOOKING_STATUS_LABELS[next]}`);
    qc.invalidateQueries({ queryKey: ["bookings"] });
    onChange?.();
  };

  const submitReject = async () => {
    const finalReason = reason === "Other" ? customNote.trim() || "Other" : reason;
    await setStatus("rejected", { rejection_reason: finalReason });
    setRejectOpen(false);
  };

  const customerName = booking.customer?.name || "Customer";
  const customerPhone = booking.customer?.phone;
  const earnings = Number(booking.price);
  const nextStep = PRO_PROGRESSION.find((s) => s.from.includes(booking.status));

  return (
    <div className="rounded-2xl border border-border bg-card p-3 sm:p-5 shadow-soft hover:shadow-float transition-all space-y-4 w-full max-w-full overflow-hidden animate-[fade-up_0.3s_ease-out]">
      <div className="flex items-start gap-4">
        <div className="w-12 h-12 rounded-2xl bg-gradient-primary text-primary-foreground grid place-items-center font-bold shrink-0">
          {customerName.charAt(0).toUpperCase()}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="font-bold truncate flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-muted-foreground" /> {customerName}
              </p>
              <p className="text-xs text-muted-foreground capitalize mt-0.5">
                {booking.category} · {booking.date} at {booking.time}
              </p>
            </div>
            <StatusBadge status={booking.status} />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 text-sm">
        <div className="rounded-xl bg-secondary/60 p-3">
          <p className="text-[10px] uppercase tracking-wide text-muted-foreground font-semibold">Estimated payout</p>
          <p className="text-lg font-extrabold text-success flex items-center gap-0.5 mt-1">
            <IndianRupee className="w-4 h-4" />
            {earnings.toLocaleString()}
          </p>
        </div>
        <div className="rounded-xl bg-secondary/60 p-3">
          <p className="text-[10px] uppercase tracking-wide text-muted-foreground font-semibold">Booking ID</p>
          <p className="text-xs font-mono mt-1 truncate">#{booking.id.slice(0, 8)}</p>
        </div>
      </div>

      <div className="rounded-xl bg-muted/40 p-3 space-y-2 text-sm">
        <div className="flex items-start gap-2">
          <MapPin className="w-4 h-4 text-primary mt-0.5 shrink-0" />
          <p className="leading-snug">{booking.address}</p>
        </div>
        {booking.notes && (
          <div className="flex items-start gap-2 pt-2 border-t border-border/50">
            <MessageSquare className="w-4 h-4 text-muted-foreground mt-0.5 shrink-0" />
            <p className="text-xs text-muted-foreground leading-snug">{booking.notes}</p>
          </div>
        )}
      </div>

      {/* Action buttons */}
      {booking.status === "pending" && (
        <div className={bookingActionGroupClass}>
          <Button
            onClick={() => setStatus("accepted")}
            disabled={busy}
            className={`${bookingActionButtonClass} bg-gradient-primary text-primary-foreground shadow-soft`}
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
            Accept
          </Button>
          <Button
            onClick={() => setRejectOpen(true)}
            disabled={busy}
            variant="outline"
            className={`${bookingActionButtonClass} border-destructive/40 text-destructive hover:bg-destructive/10`}
          >
            <XCircle className="w-4 h-4" /> Reject
          </Button>
        </div>
      )}

      {nextStep && booking.status !== "pending" && booking.status !== "completed" && (
        <div className={bookingActionGroupClass}>
          <Button
            onClick={() => nextStep.requiresOtp ? setOtpOpen(true) : setStatus(nextStep.next)}
            disabled={busy}
            className={`${bookingActionButtonClass} bg-gradient-primary text-primary-foreground`}
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <nextStep.Icon className="w-4 h-4" />}
            {nextStep.label}
          </Button>
          <Button onClick={() => setChatOpen(true)} variant="outline" className={bookingIconButtonClass}>
            <MessageSquare className="w-4 h-4" />
          </Button>
          {customerPhone && (
            <Button asChild variant="outline" className={bookingIconButtonClass}>
              <a href={`tel:${customerPhone}`}>
                <Phone className="w-4 h-4" />
              </a>
            </Button>
          )}
        </div>
      )}

      {meId && (
        <>
          <ProOtpModal
            open={otpOpen}
            onOpenChange={setOtpOpen}
            bookingId={booking.id}
            onVerified={() => { qc.invalidateQueries({ queryKey: ["bookings"] }); onChange?.(); }}
          />
          <BookingChat
            open={chatOpen}
            onOpenChange={setChatOpen}
            bookingId={booking.id}
            currentUserId={meId}
            title={`Chat with ${customerName}`}
          />
        </>
      )}

      {(booking.status === "completed" || booking.status === "rejected" || booking.status === "cancelled") && (
        <div className="text-xs text-muted-foreground italic text-center py-2">
          {booking.status === "rejected" && booking.rejection_reason
            ? `Rejected: ${booking.rejection_reason}`
            : `This booking is ${BOOKING_STATUS_LABELS[booking.status].toLowerCase()}.`}
        </div>
      )}

      <div className="flex justify-end">
        <button
          onClick={() => setReportOpen(true)}
          className="text-[11px] text-muted-foreground hover:text-destructive flex items-center gap-1"
        >
          <AlertTriangle className="w-3 h-3" /> Report customer
        </button>
      </div>
      <ReportModal
        open={reportOpen}
        onOpenChange={setReportOpen}
        bookingId={booking.id}
        reportedUserId={booking.customer_id}
      />

      {/* Reject reason dialog */}
      <Dialog open={rejectOpen} onOpenChange={setRejectOpen}>
        <DialogContent className="sm:max-w-md rounded-3xl">
          <DialogHeader>
            <DialogTitle>Why are you rejecting?</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            {["Busy", "Out of service area", "Not available", "Other"].map((r) => (
              <label
                key={r}
                className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition ${
                  reason === r ? "border-primary bg-primary/5" : "border-border hover:bg-secondary"
                }`}
              >
                <input
                  type="radio"
                  name="reason"
                  value={r}
                  checked={reason === r}
                  onChange={() => setReason(r)}
                  className="accent-primary"
                />
                <span className="text-sm font-medium">{r}</span>
              </label>
            ))}
            {reason === "Other" && (
              <div>
                <Label className="text-xs">Please specify</Label>
                <Textarea
                  value={customNote}
                  onChange={(e) => setCustomNote(e.target.value)}
                  rows={3}
                  className="rounded-xl mt-1"
                  maxLength={200}
                />
              </div>
            )}
            <div className="flex gap-2 pt-2">
              <Button
                onClick={submitReject}
                disabled={busy}
                variant="outline"
                className="flex-1 h-11 rounded-xl border-destructive/40 text-destructive hover:bg-destructive/10"
              >
                Confirm reject
              </Button>
              <Button
                onClick={() => setRejectOpen(false)}
                variant="ghost"
                className="flex-1 h-11 rounded-xl"
              >
                Cancel
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────
// CUSTOMER LIVE TRACKING CARD
// ─────────────────────────────────────────────────────────────────
const TIMELINE: BookingStatus[] = ["accepted", "on_the_way", "arriving", "reached", "started", "completed"];

export function CustomerBookingCard({ booking, onChange }: { booking: Booking; onChange?: () => void }) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [meId, setMeId] = useState<string>("");
  useEffect(() => { supabase.auth.getUser().then(({ data }) => setMeId(data.user?.id ?? "")); }, []);
  const isActive = ACTIVE_BOOKING_STATUSES.includes(booking.status);
  const pro = booking.professional;
  const currentIndex = TIMELINE.indexOf(booking.status);
  const showOtp = ["accepted","confirmed","on_the_way","arriving","reached"].includes(booking.status);

  const { data: existingReview } = useQuery({
    queryKey: ["my-review", booking.id],
    enabled: booking.status === "completed" && !!meId,
    queryFn: async () => {
      const { data } = await supabase
        .from("reviews")
        .select("id")
        .eq("booking_id", booking.id)
        .maybeSingle();
      return data;
    },
  });

  const cancel = async () => {
    if (!confirm("Cancel this booking?")) return;
    setBusy(true);
    const { error } = await supabase
      .from("bookings")
      .update({ status: "cancelled" })
      .eq("id", booking.id);
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success("Booking cancelled");
    qc.invalidateQueries({ queryKey: ["bookings"] });
    onChange?.();
  };

  return (
    <div
      className={`rounded-2xl border bg-card p-3 sm:p-5 shadow-soft w-full max-w-full overflow-hidden hover:shadow-float transition-all space-y-4 animate-[fade-up_0.3s_ease-out] ${
        isActive ? "border-primary/40 ring-1 ring-primary/20" : "border-border"
      }`}
    >
      {/* Header */}
      <div className="flex items-start gap-4">
        {pro?.photo_url ? (
          <img src={pro.photo_url} alt={pro.name} className="w-14 h-14 rounded-2xl object-cover shrink-0" />
        ) : (
          <div className="w-14 h-14 rounded-2xl bg-gradient-primary text-primary-foreground grid place-items-center font-bold text-lg shrink-0">
            {(pro?.name ?? "?").charAt(0).toUpperCase()}
          </div>
        )}
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="font-bold truncate flex items-center gap-1.5">
                {pro?.name ?? "Professional"}
                <ShieldCheck className="w-3.5 h-3.5 text-primary shrink-0" />
              </p>
              <p className="text-xs text-muted-foreground capitalize mt-0.5 flex items-center gap-2">
                <span>{booking.category}</span>
                {pro?.rating ? (
                  <span className="flex items-center gap-0.5">
                    <Star className="w-3 h-3 fill-amber-500 text-amber-500" /> {pro.rating}
                  </span>
                ) : null}
              </p>
            </div>
            <StatusBadge status={booking.status} />
          </div>
        </div>
      </div>

      {/* Live timeline */}
      {isActive && (
        <div className="rounded-xl bg-gradient-to-br from-primary/5 to-primary/0 border border-primary/20 p-4">
          <p className="text-[10px] uppercase tracking-wide font-bold text-primary mb-3">Live status</p>
          <div className="space-y-2.5">
            {TIMELINE.slice(0, 5).map((s, i) => {
              const done = currentIndex >= i;
              const active = currentIndex === i;
              return (
                <div key={s} className="flex items-center gap-3">
                  <div
                    className={`w-7 h-7 rounded-full grid place-items-center text-[10px] font-bold transition ${
                      done
                        ? "bg-gradient-primary text-primary-foreground shadow-soft"
                        : "bg-muted text-muted-foreground"
                    } ${active ? "ring-2 ring-primary/40 animate-pulse" : ""}`}
                  >
                    {done ? "✓" : i + 1}
                  </div>
                  <span
                    className={`text-sm ${
                      done ? "font-semibold text-foreground" : "text-muted-foreground"
                    }`}
                  >
                    {BOOKING_STATUS_LABELS[s]}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {showOtp && <CustomerOtpCard bookingId={booking.id} />}
      <div className="grid grid-cols-2 gap-3 text-sm">
        <div className="rounded-xl bg-secondary/60 p-3">
          <p className="text-[10px] uppercase tracking-wide text-muted-foreground font-semibold">When</p>
          <p className="text-sm font-semibold mt-1">{booking.date}</p>
          <p className="text-xs text-muted-foreground">{booking.time}</p>
        </div>
        <div className="rounded-xl bg-secondary/60 p-3">
          <p className="text-[10px] uppercase tracking-wide text-muted-foreground font-semibold">Total</p>
          <p className="text-lg font-extrabold text-primary flex items-center gap-0.5 mt-1">
            <IndianRupee className="w-4 h-4" />
            {Number(booking.price).toLocaleString()}
          </p>
        </div>
      </div>

      <div className="rounded-xl bg-muted/40 p-3 flex items-start gap-2 text-sm">
        <MapPin className="w-4 h-4 text-primary mt-0.5 shrink-0" />
        <p className="leading-snug">{booking.address}</p>
      </div>

      {/* Status messages */}
      {booking.status === "pending" && (
        <p className="text-xs text-amber-600 text-center py-1 italic">
          Waiting for {pro?.name ?? "professional"} to accept your booking…
        </p>
      )}
      {booking.status === "rejected" && (
        <div className="rounded-xl bg-destructive/10 border border-destructive/30 p-3 text-sm">
          <p className="font-semibold text-destructive">Booking declined</p>
          {booking.rejection_reason && (
            <p className="text-xs text-muted-foreground mt-1">Reason: {booking.rejection_reason}</p>
          )}
          <p className="text-xs text-muted-foreground mt-1">
            Please choose another professional from our services page.
          </p>
        </div>
      )}

      {/* Actions */}
      <div className="flex flex-wrap gap-2">
        {isActive && (
          <Button onClick={() => setChatOpen(true)} variant="outline" className="flex-1 min-w-0 basis-[calc(50%-0.25rem)] sm:basis-auto sm:min-w-[100px] h-11 rounded-xl">
            <MessageSquare className="w-4 h-4" /> Chat
          </Button>
        )}
        {pro?.phone && isActive && (
          <Button asChild variant="outline" className="flex-1 min-w-0 basis-[calc(50%-0.25rem)] sm:basis-auto sm:min-w-[100px] h-11 rounded-xl">
            <a href={`tel:${pro.phone}`}>
              <Phone className="w-4 h-4" /> Call
            </a>
          </Button>
        )}
        {(booking.status === "pending" || booking.status === "accepted" || booking.status === "confirmed") && (
          <Button
            onClick={cancel}
            disabled={busy}
            variant="outline"
            className="flex-1 min-w-0 basis-[calc(50%-0.25rem)] sm:basis-auto sm:min-w-[100px] h-11 rounded-xl border-destructive/40 text-destructive hover:bg-destructive/10"
          >
            Cancel booking
          </Button>
        )}
        {booking.status === "completed" && !existingReview && (
          <Button
            onClick={() => setReviewOpen(true)}
            className="flex-1 min-w-0 basis-full sm:basis-auto sm:min-w-[140px] h-11 rounded-xl bg-gradient-primary text-primary-foreground"
          >
            <Star className="w-4 h-4" /> Leave review
          </Button>
        )}
        {booking.status === "completed" && existingReview && (
          <span className="flex-1 min-w-0 basis-[calc(50%-0.25rem)] sm:basis-auto sm:min-w-[100px] h-11 rounded-xl bg-success/10 text-success grid place-items-center text-xs font-bold">
            ✓ Review submitted
          </span>
        )}
        {booking.status === "completed" && booking.payment_status !== "fully_paid" && Number(booking.remaining_amount) > 0 && (
          <PayRemainingButton booking={booking} />
        )}
        {(booking.status === "completed" ||
          booking.status === "rejected" ||
          isActive) && (
          <Button
            onClick={() => setReportOpen(true)}
            variant="outline"
            className="h-11 rounded-xl border-destructive/30 text-destructive hover:bg-destructive/10"
          >
            <AlertTriangle className="w-4 h-4" /> Report
          </Button>
        )}
      </div>

      <div className="flex items-center justify-between text-[11px] rounded-xl bg-muted/40 px-3 py-2">
        <span className="text-muted-foreground">Payment</span>
        <span className="font-bold text-foreground">{PAYMENT_STATUS_LABELS[booking.payment_status] ?? booking.payment_status}</span>
      </div>

      <ReviewModal open={reviewOpen} onOpenChange={setReviewOpen} booking={booking} />
      <ReportModal
        open={reportOpen}
        onOpenChange={setReportOpen}
        bookingId={booking.id}
        reportedUserId={pro?.user_id ?? null}
      />

      {meId && (
        <BookingChat
          open={chatOpen}
          onOpenChange={setChatOpen}
          bookingId={booking.id}
          currentUserId={meId}
          title={`Chat with ${pro?.name ?? "professional"}`}
        />
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────
// REALTIME HOOK
// ─────────────────────────────────────────────────────────────────
export function useBookingRealtime(userId: string | undefined) {
  const qc = useQueryClient();
  useEffect(() => {
    if (!userId) return;
    const channel = supabase
      .channel(`bookings-${userId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "bookings" }, () => {
        qc.invalidateQueries({ queryKey: ["bookings"] });
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` }, (payload) => {
        qc.invalidateQueries({ queryKey: ["notifications"] });
        const n = payload.new as { title: string; body: string | null };
        toast(n.title, { description: n.body ?? undefined });
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId, qc]);
}

// ─────────────────────────────────────────────────────────────────
// PAYMENT HELPERS
// ─────────────────────────────────────────────────────────────────
function PayRemainingButton({ booking }: { booking: Booking }) {
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const payRemaining = useServerFn(createRemainingCheckout);
  const payCash = useServerFn(markRemainingCash);
  const qc = useQueryClient();

  const onlinePay = async () => {
    setBusy(true);
    try {
      const { url } = await payRemaining({ data: { booking_id: booking.id, origin: window.location.origin } });
      if (url) window.location.href = url;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Payment failed");
    } finally {
      setBusy(false);
    }
  };
  const cashPay = async () => {
    setBusy(true);
    try {
      await payCash({ data: { booking_id: booking.id } });
      toast.success("Marked as cash — pro will confirm receipt");
      qc.invalidateQueries({ queryKey: ["bookings"] });
      setOpen(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Button
        onClick={() => setOpen(true)}
        className="flex-1 min-w-0 basis-full sm:basis-auto sm:min-w-[160px] h-11 rounded-xl bg-gradient-primary text-primary-foreground"
      >
        <CreditCard className="w-4 h-4" /> Pay remaining ₹{Number(booking.remaining_amount).toLocaleString()}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md rounded-3xl">
          <DialogHeader>
            <DialogTitle>Pay remaining balance</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="rounded-2xl bg-secondary p-4 space-y-1 text-sm">
              <div className="flex justify-between"><span className="text-muted-foreground">Total</span><span>₹{Number(booking.price).toLocaleString()}</span></div>
              <div className="flex justify-between font-bold border-t border-border pt-2"><span>Due now</span><span className="text-primary">₹{Number(booking.remaining_amount).toLocaleString()}</span></div>
            </div>
            <Button onClick={onlinePay} disabled={busy} className="w-full h-12 rounded-xl bg-gradient-primary text-primary-foreground">
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <CreditCard className="w-4 h-4" />} Pay online
            </Button>
            <Button onClick={cashPay} disabled={busy} variant="outline" className="w-full h-12 rounded-xl">
              <Wallet className="w-4 h-4" /> Pay cash to professional
            </Button>
            <p className="text-[11px] text-muted-foreground text-center flex items-center justify-center gap-1">
              <ShieldCheck className="w-3 h-3 text-success" /> Secure · 100% refundable on dispute
            </p>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function ProPaymentSummary({ booking }: { booking: Booking }) {
  const [busy, setBusy] = useState(false);
  const confirmCash = useServerFn(confirmCashReceived);
  const qc = useQueryClient();
  const onConfirm = async () => {
    setBusy(true);
    try {
      await confirmCash({ data: { booking_id: booking.id } });
      toast.success("Payment confirmed");
      qc.invalidateQueries({ queryKey: ["bookings"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="rounded-xl bg-muted/40 p-3 space-y-2 text-xs">
      <div className="flex justify-between"><span className="text-muted-foreground">Final amount</span><span className="font-semibold">₹{Number(booking.remaining_amount).toLocaleString()}</span></div>
      <div className="flex justify-between"><span className="text-muted-foreground">Payment</span><span className="font-semibold">{PAYMENT_STATUS_LABELS[booking.payment_status]}</span></div>
      {booking.status === "completed" && booking.remaining_method === "cash" && !booking.pro_confirmed_payment && (
        <Button onClick={onConfirm} disabled={busy} className="w-full h-10 rounded-xl bg-gradient-primary text-primary-foreground mt-2">
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wallet className="w-4 h-4" />} Confirm cash received
        </Button>
      )}
    </div>
  );
}
