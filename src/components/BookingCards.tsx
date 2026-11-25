import { useState, useEffect } from "react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2, XCircle, Clock, MapPin, Navigation, PlayCircle,
  Flag, IndianRupee, User, MessageSquare, Star, ShieldCheck, Loader2, KeyRound, Heart, Repeat2,
  AlertTriangle, CreditCard, Wallet,
} from "lucide-react";
import {
  type Booking, type BookingStatus, BOOKING_STATUS_LABELS, ACTIVE_BOOKING_STATUSES,
  PAYMENT_STATUS_LABELS, canAccessBookingChat,
} from "@/lib/types";
import { BookingChat } from "./BookingChat";
import { BookingLocationMap } from "./BookingLocationMap";
import { CustomerOtpCard, ProOtpModal } from "./BookingOtp";
import { ReviewModal } from "./ReviewModal";
import { ReportModal } from "./ReportModal";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { createRemainingCheckout, markRemainingCash, confirmCashReceived } from "@/lib/payments.functions";

const STATUS_TONE: Record<BookingStatus, string> = {
  pending: "bg-warning/15 text-warning-foreground border-warning/30",
  accepted: "bg-success/15 text-success border-success/30",
  rejected: "bg-destructive/15 text-destructive border-destructive/30",
  confirmed: "bg-primary/15 text-primary border-primary/30",
  on_the_way: "bg-primary/15 text-primary border-primary/30",
  arriving: "bg-primary/15 text-primary border-primary/30",
  reached: "bg-primary/15 text-primary border-primary/30",
  started: "bg-primary/15 text-primary border-primary/30",
  in_progress: "bg-primary/15 text-primary border-primary/30",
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
      className={`inline-flex items-center gap-1 text-[10px] uppercase font-bold tracking-normal px-2 py-1 rounded-full border ${STATUS_TONE[status]}`}
    >
      {(status === "on_the_way" || status === "arriving" || status === "started" || status === "in_progress") && (
        <span className="w-1.5 h-1.5 rounded-full bg-current animate-pulse" />
      )}
      {BOOKING_STATUS_LABELS[status]}
    </span>
  );
}

function ProtectedBookingBanner({ booking }: { booking: Booking }) {
  if (!booking.protection_eligible) return null;
  return (
    <div className="flex items-start gap-2 border-y border-primary/20 bg-sage px-3 py-2 text-xs text-primary">
      <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
      <span><strong>ProService Protected Booking</strong><br /><span className="font-normal">Platform support access only; not insurance or a guaranteed refund.</span></span>
    </div>
  );
}

const bookingActionGroupClass = "booking-action-group flex w-full max-w-full min-w-0 flex-col gap-2 sm:flex-row sm:flex-wrap";
const bookingActionButtonClass = "booking-action-button w-full max-w-full min-w-0 flex-none sm:flex-1 sm:basis-auto h-auto min-h-11 rounded-lg px-3 py-2 text-xs sm:text-sm !whitespace-normal text-center leading-tight";
const bookingIconButtonClass = "booking-action-button w-full max-w-full min-w-0 flex-none sm:w-11 sm:flex-none h-11 rounded-lg px-3 sm:px-0";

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
    qc.invalidateQueries({ queryKey: ["rewards"] });
    qc.invalidateQueries({ queryKey: ["reward-history"] });
    onChange?.();
  };

  const submitReject = async () => {
    const finalReason = reason === "Other" ? customNote.trim() || "Other" : reason;
    await setStatus("rejected", { rejection_reason: finalReason });
    setRejectOpen(false);
  };

  const customerName = booking.customer?.name || "Customer";
  const bookingTotal = Number(booking.price);
  const nextStep = PRO_PROGRESSION.find((s) => s.from.includes(booking.status));

  return (
    <div className="booking-card rounded-lg border border-border bg-card p-3 sm:p-5 shadow-soft hover:shadow-float transition-all space-y-4 w-full max-w-full overflow-hidden animate-[fade-up_0.3s_ease-out]">
      <div className="flex items-start gap-4">
        <div className="w-12 h-12 rounded-lg bg-primary text-primary-foreground grid place-items-center font-bold shrink-0">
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
            <div className="flex flex-wrap items-center justify-end gap-2">
              <StatusBadge status={booking.status} />
              {booking.is_repeat_booking && <span className="inline-flex items-center gap-1 border border-primary/20 bg-sage px-2 py-1 text-[10px] font-semibold text-primary"><Repeat2 className="h-3 w-3" /> Repeat booking</span>}
            </div>
          </div>
        </div>
      </div>

      <ProtectedBookingBanner booking={booking} />

      <div className="grid grid-cols-2 gap-3 text-sm">
        <div className="rounded-lg bg-secondary/60 p-3">
          <p className="text-[10px] uppercase tracking-normal text-muted-foreground font-semibold">Booking total</p>
          <p className="text-lg font-extrabold text-success flex items-center gap-0.5 mt-1">
            <IndianRupee className="w-4 h-4" />
            {bookingTotal.toLocaleString()}
          </p>
        </div>
        <div className="rounded-lg bg-secondary/60 p-3">
          <p className="text-[10px] uppercase tracking-normal text-muted-foreground font-semibold">Booking ID</p>
          <p className="text-xs font-mono mt-1 truncate">#{booking.id.slice(0, 8)}</p>
        </div>
      </div>

      {booking.status === "completed" && (
        <div className="space-y-2 border-y border-border py-3 text-xs">
          <div className="flex justify-between gap-3"><span>Gross service value</span><span>₹{Number(booking.service_value).toLocaleString()}</span></div>
          <div className="flex justify-between gap-3 text-muted-foreground"><span>Recorded platform commission {booking.commission_rate === null ? "(rate not recorded)" : `(${Number(booking.commission_rate).toLocaleString()}%)`}</span><span>₹{Number(booking.platform_fee).toLocaleString()}</span></div>
          <div className="flex justify-between gap-3 border-t border-border pt-2 font-semibold"><span>Estimated net before settlement</span><span>₹{(Number(booking.service_value) - Number(booking.platform_fee)).toLocaleString()}</span></div>
          <p className="text-[11px] text-muted-foreground">Estimated from recorded service value and fee; this is not a payout confirmation.</p>
        </div>
      )}

      <div className="rounded-lg bg-muted/40 p-3 space-y-2 text-sm">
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
      {ACTIVE_BOOKING_STATUSES.includes(booking.status) && (
        <BookingLocationMap bookingId={booking.id} professionalId={booking.professional_id} viewer="professional" address={booking.address} />
      )}

      {/* Action buttons */}
      {booking.status === "pending" && (
        <div className={bookingActionGroupClass}>
          <Button
            onClick={() => setStatus("accepted")}
            disabled={busy}
            className={`${bookingActionButtonClass} bg-primary text-primary-foreground shadow-soft`}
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
            className={`${bookingActionButtonClass} bg-primary text-primary-foreground`}
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <nextStep.Icon className="w-4 h-4" />}
            {nextStep.label}
          </Button>
        </div>
      )}

      {canAccessBookingChat(booking.status) && (
        <div className={bookingActionGroupClass}>
          <Button onClick={() => setChatOpen(true)} variant="outline" className={bookingActionButtonClass}>
            <MessageSquare className="w-4 h-4" /> Chat with customer
          </Button>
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
            counterpartId={booking.customer_id}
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
        <Button variant="ghost"
          onClick={() => setReportOpen(true)}
          className="text-[11px] text-muted-foreground hover:text-destructive flex items-center gap-1"
        >
          <AlertTriangle className="w-3 h-3" /> Report customer
        </Button>
      </div>
      <ReportModal
        open={reportOpen}
        onOpenChange={setReportOpen}
        bookingId={booking.id}
        reportedUserId={booking.customer_id}
      />

      {/* Reject reason dialog */}
      <Dialog open={rejectOpen} onOpenChange={setRejectOpen}>
        <DialogContent className="sm:max-w-md rounded-lg">
          <DialogHeader>
            <DialogTitle>Why are you rejecting?</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            {["Busy", "Out of service area", "Not available", "Other"].map((r) => (
              <label
                key={r}
                className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition ${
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
                  className="rounded-lg mt-1"
                  maxLength={200}
                />
              </div>
            )}
            <div className="flex gap-2 pt-2">
              <Button
                onClick={submitReject}
                disabled={busy}
                variant="outline"
                className="flex-1 h-11 rounded-lg border-destructive/40 text-destructive hover:bg-destructive/10"
              >
                Confirm reject
              </Button>
              <Button
                onClick={() => setRejectOpen(false)}
                variant="ghost"
                className="flex-1 h-11 rounded-lg"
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

export function CustomerBookingCard({
  booking,
  onChange,
  isFavorite = false,
  favoriteBusy = false,
  favoriteLoading = false,
  canBookAgain = false,
  bookAgainLoading = false,
  bookAgainStatus,
  onToggleFavorite,
  onBookAgain,
}: {
  booking: Booking;
  onChange?: () => void;
  isFavorite?: boolean;
  favoriteBusy?: boolean;
  favoriteLoading?: boolean;
  canBookAgain?: boolean;
  bookAgainLoading?: boolean;
  bookAgainStatus?: string;
  onToggleFavorite?: () => void;
  onBookAgain?: () => void;
}) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [viewReviewOpen, setViewReviewOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [meId, setMeId] = useState<string>("");
  useEffect(() => { supabase.auth.getUser().then(({ data }) => setMeId(data.user?.id ?? "")); }, []);
  const isActive = ACTIVE_BOOKING_STATUSES.includes(booking.status);
  const pro = booking.professional;
  const currentIndex = TIMELINE.indexOf(booking.status);
  const showOtp = ["accepted","confirmed","on_the_way","arriving","reached"].includes(booking.status);
  const canTrackLocation = ["accepted", "confirmed", "on_the_way", "arriving", "reached", "started", "in_progress"].includes(booking.status);

  const { data: existingReview } = useQuery({
    queryKey: ["my-review", booking.id],
    enabled: booking.status === "completed" && !!meId,
    queryFn: async () => {
      const { data } = await supabase
        .from("reviews")
        .select("id, rating, comment, tags, photos, created_at")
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
    qc.invalidateQueries({ queryKey: ["rewards"] });
    qc.invalidateQueries({ queryKey: ["reward-history"] });
    onChange?.();
  };

  return (
    <div
      className={`booking-card rounded-lg border bg-card p-3 sm:p-5 shadow-soft w-full max-w-full overflow-hidden hover:shadow-float transition-all space-y-4 animate-[fade-up_0.3s_ease-out] ${
        isActive ? "border-primary/40 ring-1 ring-primary/20" : "border-border"
      }`}
    >
      {/* Header */}
      <div className="flex items-start gap-4">
        {pro?.photo_url ? (
          <img src={pro.photo_url} alt={pro.name} className="w-14 h-14 rounded-lg object-cover shrink-0" />
        ) : (
          <div className="w-14 h-14 rounded-lg bg-primary text-primary-foreground grid place-items-center font-bold text-lg shrink-0">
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
                    <Star className="w-3 h-3 fill-warning text-warning-foreground" /> {pro.rating}
                  </span>
                ) : null}
              </p>
            </div>
            <StatusBadge status={booking.status} />
          </div>
        </div>
      </div>

      <ProtectedBookingBanner booking={booking} />

      {canTrackLocation && (
        <>
          <LiveLocationShareStatus professionalId={booking.professional_id} bookingId={booking.id} />
          <BookingLocationMap bookingId={booking.id} professionalId={booking.professional_id} viewer="customer" />
        </>
      )}

      {/* Live timeline */}
      {isActive && (
        <div className="border-y border-border py-4">
          <p className="text-[10px] uppercase tracking-normal font-bold text-primary mb-3">Live status</p>
          <div className="booking-timeline">
            {TIMELINE.slice(0, 5).map((s, i) => {
              const done = currentIndex >= i;
              const active = currentIndex === i;
              return (
                <div key={s} className="flex items-center gap-3">
                  <div
                    className={`w-7 h-7 rounded-full grid place-items-center text-[10px] font-bold transition ${
                      done
                        ? "bg-primary text-primary-foreground shadow-soft"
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
        <div className="rounded-lg bg-secondary/60 p-3">
          <p className="text-[10px] uppercase tracking-normal text-muted-foreground font-semibold">When</p>
          <p className="text-sm font-semibold mt-1">{booking.date}</p>
          <p className="text-xs text-muted-foreground">{booking.time}</p>
        </div>
        <div className="rounded-lg bg-secondary/60 p-3">
          <p className="text-[10px] uppercase tracking-normal text-muted-foreground font-semibold">Total</p>
          <p className="text-lg font-extrabold text-primary flex items-center gap-0.5 mt-1">
            <IndianRupee className="w-4 h-4" />
            {Number(booking.price).toLocaleString()}
          </p>
        </div>
      </div>

      <div className="rounded-lg bg-muted/40 p-3 flex items-start gap-2 text-sm">
        <MapPin className="w-4 h-4 text-primary mt-0.5 shrink-0" />
        <p className="leading-snug">{booking.address}</p>
      </div>
      {Number(booking.reward_discount ?? 0) > 0 && <p className="text-xs font-semibold text-primary">Reward discount applied: ₹{Number(booking.reward_discount).toLocaleString()}</p>}

      {/* Status messages */}
      {booking.status === "pending" && (
        <p className="text-xs text-warning-foreground text-center py-1 italic">
          Waiting for {pro?.name ?? "professional"} to accept your booking…
        </p>
      )}
      {booking.status === "rejected" && (
        <div className="rounded-lg bg-destructive/10 border border-destructive/30 p-3 text-sm">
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
      <div className={bookingActionGroupClass}>
        {canAccessBookingChat(booking.status) && (
          <Button onClick={() => setChatOpen(true)} variant="outline" className={bookingActionButtonClass}>
            <MessageSquare className="w-4 h-4" /> Chat
          </Button>
        )}
        {(booking.status === "pending" || booking.status === "accepted" || booking.status === "confirmed") && (
          <Button
            onClick={cancel}
            disabled={busy}
            variant="outline"
            className={`${bookingActionButtonClass} border-destructive/40 text-destructive hover:bg-destructive/10`}
          >
            Cancel booking
          </Button>
        )}
        {booking.status === "completed" && !existingReview && (
          <Button
            onClick={() => setReviewOpen(true)}
            className={`${bookingActionButtonClass} bg-primary text-primary-foreground`}
          >
            <Star className="w-4 h-4" /> Leave review
          </Button>
        )}
        {booking.status === "completed" && onToggleFavorite && (
          <Button
            onClick={onToggleFavorite}
            disabled={favoriteBusy || favoriteLoading}
            aria-label={isFavorite ? `Remove ${pro?.name ?? "professional"} from Favorites` : `Save ${pro?.name ?? "professional"} to Favorites`}
            aria-pressed={isFavorite}
            variant={isFavorite ? "secondary" : "outline"}
            className={bookingActionButtonClass}
          >
            <Heart className={isFavorite ? "fill-destructive text-destructive" : ""} />
            {isFavorite ? "Favorite" : "Add to Favorites"}
          </Button>
        )}
        {booking.status === "completed" && onBookAgain && (
          <Button
            onClick={onBookAgain}
            disabled={bookAgainLoading || !canBookAgain}
            className={bookingActionButtonClass}
          >
            <Repeat2 className="w-4 h-4" /> Book again
          </Button>
        )}
        {booking.status === "completed" && existingReview && (
          <Button
            onClick={() => setViewReviewOpen(true)}
            variant="outline"
            className={bookingActionButtonClass}
          >
            <Star className="w-4 h-4" /> View review
          </Button>
        )}
        {booking.status === "completed" && !bookAgainLoading && !canBookAgain && (
          <div className="w-full min-w-0 space-y-2">
            <p className="text-xs text-muted-foreground">{bookAgainStatus ?? "This professional is currently unavailable."}</p>
            <Button asChild variant="outline" className={bookingActionButtonClass}>
              <Link to="/services" search={{ cat: booking.category }}>View similar professionals</Link>
            </Button>
          </div>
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
            className={`${bookingActionButtonClass} border-destructive/30 text-destructive hover:bg-destructive/10`}
          >
            <AlertTriangle className="w-4 h-4" /> Report
          </Button>
        )}
      </div>

      <div className="flex items-center justify-between text-[11px] rounded-lg bg-muted/40 px-3 py-2">
        <span className="text-muted-foreground">Payment</span>
        <span className="font-bold text-foreground">{PAYMENT_STATUS_LABELS[booking.payment_status] ?? booking.payment_status}</span>
      </div>

      <ReviewModal open={reviewOpen} onOpenChange={setReviewOpen} booking={booking} />
      <Dialog open={viewReviewOpen} onOpenChange={setViewReviewOpen}>
        <DialogContent className="sm:max-w-lg rounded-lg">
          <DialogHeader>
            <DialogTitle>Your review of {pro?.name ?? "this professional"}</DialogTitle>
          </DialogHeader>
          {existingReview && (
            <div className="space-y-4">
              <div className="flex items-center gap-1" aria-label={`${existingReview.rating} out of 5 stars`}>
                {[1, 2, 3, 4, 5].map((star) => (
                  <Star key={star} className={`h-5 w-5 ${star <= existingReview.rating ? "fill-warning text-warning-foreground" : "text-muted-foreground/30"}`} />
                ))}
                <span className="ml-2 text-xs text-muted-foreground">{new Date(existingReview.created_at).toLocaleDateString()}</span>
              </div>
              {existingReview.comment && <p className="whitespace-pre-wrap text-sm leading-relaxed">{existingReview.comment}</p>}
              {existingReview.tags.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {existingReview.tags.map((tag) => <span key={tag} className="border border-border bg-secondary px-2 py-1 text-xs">{tag}</span>)}
                </div>
              )}
              {existingReview.photos.length > 0 && (
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {existingReview.photos.map((photo, index) => <img key={`${photo}-${index}`} src={photo} alt={`Photo from your review ${index + 1}`} className="aspect-square w-full object-cover" />)}
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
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
          counterpartId={pro?.user_id}
          currentUserId={meId}
          title={`Chat with ${pro?.name ?? "professional"}`}
        />
      )}
    </div>
  );
}

function LiveLocationShareStatus({ professionalId, bookingId }: { professionalId: string; bookingId: string }) {
  const queryClient = useQueryClient();
  const location = useQuery({
    queryKey: ["booking-live-location-status", bookingId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("professional_live_locations")
        .select("updated_at")
        .eq("professional_id", professionalId)
        .maybeSingle();
      if (error) throw error;
      return data?.updated_at ?? null;
    },
    refetchInterval: 30000,
  });

  useEffect(() => {
    const channel = supabase
      .channel(`booking-location-${bookingId}-${crypto.randomUUID()}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "professional_live_locations", filter: `professional_id=eq.${professionalId}` }, () => {
        void queryClient.invalidateQueries({ queryKey: ["booking-live-location-status", bookingId] });
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "professional_live_locations", filter: `professional_id=eq.${professionalId}` }, () => {
        void queryClient.invalidateQueries({ queryKey: ["booking-live-location-status", bookingId] });
      })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [bookingId, professionalId, queryClient]);

  const updatedAt = location.data ? Date.parse(location.data) : null;
  const ageSeconds = updatedAt === null ? null : Math.max(0, Math.floor((Date.now() - updatedAt) / 1000));
  const lastShared = ageSeconds === null ? "" : ageSeconds < 60 ? `Updated ${ageSeconds} sec ago` : `Updated about ${Math.floor(ageSeconds / 60)} min ago`;

  return (
    <div role="status" aria-live="polite" className="flex items-start gap-2 border-y border-border py-3 text-xs">
      <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
      <p className="min-w-0">{location.isLoading ? "Checking live location sharing…" : location.isError ? "Live location sharing status couldn’t be checked." : ageSeconds === null ? "The professional isn’t currently sharing a live location." : `Live location sharing is on. ${lastShared}.`}</p>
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
        qc.invalidateQueries({ queryKey: ["rewards"] });
        qc.invalidateQueries({ queryKey: ["reward-history"] });
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` }, (payload) => {
        qc.invalidateQueries({ queryKey: ["notifications"] });
        qc.invalidateQueries({ queryKey: ["rewards"] });
        qc.invalidateQueries({ queryKey: ["reward-history"] });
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
        className={`${bookingActionButtonClass} bg-primary text-primary-foreground`}
      >
        <CreditCard className="w-4 h-4" /> Pay remaining ₹{Number(booking.remaining_amount).toLocaleString()}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md rounded-lg">
          <DialogHeader>
            <DialogTitle>Pay remaining balance</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="rounded-lg bg-secondary p-4 space-y-1 text-sm">
              <div className="flex justify-between"><span className="text-muted-foreground">Total</span><span>₹{Number(booking.price).toLocaleString()}</span></div>
              <div className="flex justify-between font-bold border-t border-border pt-2"><span>Due now</span><span className="text-primary">₹{Number(booking.remaining_amount).toLocaleString()}</span></div>
            </div>
            <Button onClick={onlinePay} disabled={busy} className="w-full h-12 rounded-lg bg-primary text-primary-foreground">
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <CreditCard className="w-4 h-4" />} Pay online
            </Button>
            <Button onClick={cashPay} disabled={busy} variant="outline" className="w-full h-12 rounded-lg">
              <Wallet className="w-4 h-4" /> Pay cash to professional
            </Button>
            <p className="text-[11px] text-muted-foreground text-center flex items-center justify-center gap-1">
              <ShieldCheck className="w-3 h-3 text-success" /> Booking payment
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
    <div className="rounded-lg bg-muted/40 p-3 space-y-2 text-xs">
      <div className="flex justify-between"><span className="text-muted-foreground">Final amount</span><span className="font-semibold">₹{Number(booking.remaining_amount).toLocaleString()}</span></div>
      <div className="flex justify-between"><span className="text-muted-foreground">Payment</span><span className="font-semibold">{PAYMENT_STATUS_LABELS[booking.payment_status]}</span></div>
      {booking.status === "completed" && booking.remaining_method === "cash" && !booking.pro_confirmed_payment && (
        <Button onClick={onConfirm} disabled={busy} className="w-full h-10 rounded-lg bg-primary text-primary-foreground mt-2">
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wallet className="w-4 h-4" />} Confirm cash received
        </Button>
      )}
    </div>
  );
}
