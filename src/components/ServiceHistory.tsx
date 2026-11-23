import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CalendarCheck, Clock3, MapPin, ReceiptText, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ReportModal } from "@/components/ReportModal";
import { useAuth } from "@/lib/auth";
import { useBookingEvents, useMySupportCases, supportCaseReference } from "@/lib/booking-support";
import { useMyBookingsQuery } from "@/lib/queries";
import {
  BOOKING_STATUS_LABELS,
  CATEGORIES,
  DISPUTE_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
  type Booking,
} from "@/lib/types";
import { supabase } from "@/integrations/supabase/client";

type ServiceReview = { booking_id: string; rating: number; comment: string | null; created_at: string };

function statusLabel(value: string | null, labels: Record<string, string>) {
  if (!value) return "Not recorded";
  return Object.entries(labels).find(([key]) => key === value)?.[1] ?? value.replaceAll("_", " ");
}

function eventLabel(event: { event_type: string; previous_status: string | null; new_status: string | null; details: unknown }) {
  if (event.event_type === "booking_created") return "Booking request recorded";
  if (event.event_type === "status_changed") {
    const from = statusLabel(event.previous_status, BOOKING_STATUS_LABELS as Record<string, string>);
    const to = statusLabel(event.new_status, BOOKING_STATUS_LABELS as Record<string, string>);
    return `${from} → ${to}`;
  }
  if (event.event_type === "payment_status_changed") {
    const details = event.details;
    if (details && typeof details === "object" && !Array.isArray(details) && "payment_status" in details) {
      const value = details.payment_status;
      if (typeof value === "string") return `Payment: ${statusLabel(value, PAYMENT_STATUS_LABELS as Record<string, string>)}`;
    }
    return "Payment status updated";
  }
  return event.event_type.replaceAll("_", " ");
}

export function ServiceHistory() {
  const { user, profile } = useAuth();
  const { data: bookings = [], isLoading, isError, refetch } = useMyBookingsQuery(user?.id);
  const completed = useMemo(() => bookings.filter((booking) => booking.status === "completed"), [bookings]);
  const bookingIds = useMemo(() => completed.map((booking) => booking.id), [completed]);
  const { data: events = [], isLoading: eventsLoading, isError: eventsError } = useBookingEvents(bookingIds);
  const { data: cases = [], isError: casesError } = useMySupportCases(user?.id);
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);
  const [supportBooking, setSupportBooking] = useState<Booking | null>(null);

  const reviewsQuery = useQuery({
    queryKey: ["service-history-reviews", user?.id, bookingIds],
    enabled: Boolean(user?.id && bookingIds.length > 0),
    queryFn: async () => {
      if (!user?.id || bookingIds.length === 0) return [];
      const { data, error } = await supabase
        .from("reviews")
        .select("booking_id, rating, comment, created_at")
        .eq("customer_id", user.id)
        .in("booking_id", bookingIds);
      if (error) throw error;
      return (data ?? []) as ServiceReview[];
    },
  });

  const eventsByBooking = useMemo(() => {
    const grouped = new Map<string, typeof events>();
    for (const event of events) {
      const list = grouped.get(event.booking_id) ?? [];
      list.push(event);
      grouped.set(event.booking_id, list);
    }
    return grouped;
  }, [events]);
  const reviewByBooking = useMemo(
    () => new Map((reviewsQuery.data ?? []).map((review) => [review.booking_id, review])),
    [reviewsQuery.data],
  );
  const casesByBooking = useMemo(() => {
    const grouped = new Map<string, typeof cases>();
    for (const supportCase of cases) {
      if (!supportCase.booking_id) continue;
      const list = grouped.get(supportCase.booking_id) ?? [];
      list.push(supportCase);
      grouped.set(supportCase.booking_id, list);
    }
    return grouped;
  }, [cases]);

  if (isLoading) return <div className="space-y-4" aria-label="Loading service history"><div className="h-24 animate-pulse bg-muted" /><div className="h-24 animate-pulse bg-muted" /></div>;
  if (isError) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 border-y border-border py-6">
        <p className="text-sm text-muted-foreground">Your service history couldn’t be loaded.</p>
        <Button variant="outline" onClick={() => { void refetch(); }}>Try again</Button>
      </div>
    );
  }

  return (
    <section className="space-y-5">
      <div className="border-b border-border pb-4">
        <h1 className="text-2xl font-extrabold">My Service History</h1>
        <p className="mt-1 text-sm text-muted-foreground">Completed services and their recorded details.</p>
        <p className="mt-2 text-xs text-muted-foreground">Need the service again? Find your previous professional under Recently Booked Professionals.</p>
      </div>
      {casesError && <p role="status" className="text-sm text-muted-foreground">Support case status couldn’t be loaded.</p>}
      {reviewsQuery.isError && <p role="status" className="text-sm text-muted-foreground">Review details couldn’t be loaded.</p>}
      {completed.length === 0 ? (
        <div className="border-y border-border py-10 text-center">
          <ReceiptText className="mx-auto h-7 w-7 text-muted-foreground" />
          <p className="mt-3 font-semibold">No completed services yet</p>
          <p className="mt-1 text-sm text-muted-foreground">Completed bookings will appear here.</p>
        </div>
      ) : (
        <div className="divide-y divide-border">
          {completed.map((booking) => {
            const category = CATEGORIES.find((item) => item.id === booking.category)?.name ?? booking.category;
            const relatedCases = casesByBooking.get(booking.id) ?? [];
            return (
              <article key={booking.id} className="grid gap-4 py-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-bold">{category}</h2>
                    <span className="border border-border px-2 py-0.5 text-[11px] font-semibold">Completed</span>
                    {booking.protection_eligible && (
                      <span className="inline-flex items-center gap-1 border border-primary/30 bg-sage px-2 py-0.5 text-[11px] font-semibold text-primary">
                        <ShieldCheck className="h-3.5 w-3.5" /> ProService Protected Booking
                      </span>
                    )}
                  </div>
                  <p className="mt-2 text-sm">{booking.professional?.name ?? "Professional profile unavailable"}</p>
                  <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground"><CalendarCheck className="h-3.5 w-3.5" /> Service date {booking.date}</p>
                  <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground"><Clock3 className="h-3.5 w-3.5" /> {booking.completed_at ? `Completed ${new Date(booking.completed_at).toLocaleString()}` : "Completion date not recorded for this booking"}</p>
                  <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground"><MapPin className="h-3.5 w-3.5" /><span className="break-words">{booking.address}</span></p>
                  <p className="mt-2 text-sm font-semibold">₹{Number(booking.price).toLocaleString()} <span className="font-normal text-muted-foreground">· {PAYMENT_STATUS_LABELS[booking.payment_status]}</span></p>
                  {casesError ? null : relatedCases.length > 0 ? (
                    <p className="mt-2 text-xs text-muted-foreground">
                      Support: {relatedCases.map((supportCase) => `${supportCaseReference(supportCase.id)} · ${DISPUTE_STATUS_LABELS[supportCase.status]}`).join("; ")}
                    </p>
                  ) : <p className="mt-2 text-xs text-muted-foreground">No support cases filed for this booking.</p>}
                </div>
                <div className="flex min-w-0 flex-col gap-2 sm:w-44">
                  <Button variant="outline" className="w-full" onClick={() => setSelectedBooking(booking)}>View service record</Button>
                  <Button variant="outline" className="w-full" onClick={() => setSupportBooking(booking)}>Get booking support</Button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <Dialog open={Boolean(selectedBooking)} onOpenChange={(open) => !open && setSelectedBooking(null)}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          {selectedBooking && (() => {
            const booking = selectedBooking;
            const category = CATEGORIES.find((item) => item.id === booking.category)?.name ?? booking.category;
            const serviceAmount = Number(booking.service_value) > 0
              ? Number(booking.service_value)
              : Number(booking.price) + Number(booking.reward_discount ?? 0);
            const platformFee = Number(booking.platform_fee ?? 0);
            const review = reviewByBooking.get(booking.id);
            const bookingEvents = eventsByBooking.get(booking.id) ?? [];
            return (
              <>
                <DialogHeader>
                  <DialogTitle>Service record</DialogTitle>
                </DialogHeader>
                <section id="service-receipt-print" className="service-receipt-print space-y-4 border-y border-border py-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-lg font-extrabold text-primary">ProService</p>
                      <p className="mt-1 text-xs text-muted-foreground">Service receipt · {new Date().toLocaleString()}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs font-semibold text-muted-foreground">Booking reference</p>
                      <p className="break-all font-mono text-xs">{booking.id}</p>
                    </div>
                  </div>
                  <div className="grid gap-3 border-y border-border py-4 sm:grid-cols-2">
                    <div><p className="text-[11px] font-semibold text-muted-foreground">Customer</p><p className="text-sm">{profile?.name ?? "Account holder"}</p>{user?.email && <p className="break-all text-xs text-muted-foreground">{user.email}</p>}</div>
                    <div><p className="text-[11px] font-semibold text-muted-foreground">Professional</p><p className="text-sm">{booking.professional?.name ?? "Profile unavailable"}</p></div>
                    <div><p className="text-[11px] font-semibold text-muted-foreground">Service</p><p className="text-sm">{category}</p></div>
                    <div><p className="text-[11px] font-semibold text-muted-foreground">Service date</p><p className="text-sm">{booking.date} · {booking.time}</p></div>
                    <div><p className="text-[11px] font-semibold text-muted-foreground">Completion date</p><p className="text-sm">{booking.completed_at ? new Date(booking.completed_at).toLocaleString() : "Not recorded for this booking"}</p></div>
                    <div><p className="text-[11px] font-semibold text-muted-foreground">Service address</p><p className="break-words text-sm">{booking.address}</p></div>
                  </div>
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between gap-3"><span>Service amount</span><span>₹{serviceAmount.toLocaleString()}</span></div>
                    {platformFee > 0 && <div className="flex justify-between gap-3 text-muted-foreground"><span>Platform fee (included)</span><span>₹{platformFee.toLocaleString()}</span></div>}
                    {Number(booking.reward_discount ?? 0) > 0 && <div className="flex justify-between gap-3 text-primary"><span>Reward discount</span><span>−₹{Number(booking.reward_discount).toLocaleString()}</span></div>}
                    <div className="flex justify-between gap-3 border-t border-border pt-3 font-bold"><span>Final total</span><span>₹{Number(booking.price).toLocaleString()}</span></div>
                    <div className="flex justify-between gap-3 text-muted-foreground"><span>Payment status</span><span>{PAYMENT_STATUS_LABELS[booking.payment_status]}</span></div>
                    <div className="flex justify-between gap-3 text-muted-foreground"><span>Booking status</span><span>{BOOKING_STATUS_LABELS[booking.status]}</span></div>
                  </div>
                  {booking.protection_eligible && (
                    <p className="flex items-center gap-2 border-t border-border pt-3 text-xs font-semibold text-primary">
                      <ShieldCheck className="h-4 w-4" /> ProService Protected Booking · platform booking records and support access; not insurance or a guaranteed refund.
                    </p>
                  )}
                </section>
                <div className="flex flex-wrap justify-end gap-2 print:hidden">
                  <Button variant="outline" onClick={() => window.print()}><ReceiptText className="h-4 w-4" /> Print or save receipt</Button>
                </div>
                <section className="space-y-4 print:hidden">
                  <div>
                    <h3 className="font-bold">Booking timeline</h3>
                    {eventsLoading ? <p className="mt-2 text-sm text-muted-foreground">Loading recorded events…</p> : eventsError ? <p className="mt-2 text-sm text-muted-foreground">Timeline events couldn’t be loaded.</p> : bookingEvents.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">No earlier timeline events were recorded.</p> : (
                      <ol className="mt-3 space-y-3 border-l border-border pl-4">
                        {bookingEvents.map((event) => <li key={event.id}><p className="text-sm font-medium">{eventLabel(event)}</p><p className="text-xs text-muted-foreground">{new Date(event.created_at).toLocaleString()}</p></li>)}
                      </ol>
                    )}
                  </div>
                  <div className="border-t border-border pt-4">
                    <h3 className="font-bold">Your review</h3>
                    {reviewsQuery.isError ? <p className="mt-1 text-sm text-muted-foreground">Review details couldn’t be loaded.</p> : review ? <><p className="mt-1 text-sm">{review.rating} out of 5 stars</p>{review.comment && <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">{review.comment}</p>}</> : <p className="mt-1 text-sm text-muted-foreground">No review was submitted for this booking.</p>}
                  </div>
                </section>
              </>
            );
          })()}
        </DialogContent>
      </Dialog>

      <ReportModal
        open={Boolean(supportBooking)}
        onOpenChange={(open) => !open && setSupportBooking(null)}
        bookingId={supportBooking?.id ?? null}
        reportedUserId={supportBooking?.professional?.user_id ?? null}
      />
    </section>
  );
}