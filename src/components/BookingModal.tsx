import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { type Professional, type ServicePackage, computePaymentSplit } from "@/lib/types";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/client";
import { useServerFn } from "@tanstack/react-start";
import { createTokenCheckout } from "@/lib/payments.functions";
import { toast } from "sonner";
import { Calendar, Clock, MapPin, ShieldCheck, Lock, CreditCard, Loader2 } from "lucide-react";
import { usePackages, PackageCards } from "./Packages";

const TIMES = ["09:00", "10:00", "11:00", "12:00", "14:00", "15:00", "16:00", "17:00", "18:00"];

export function BookingModal({
  pro,
  open,
  onOpenChange,
  onLogin,
  onBooked,
}: {
  pro: Professional | null;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onLogin: () => void;
  onBooked?: () => void;
}) {
  const { user } = useAuth();
  const today = new Date().toISOString().slice(0, 10);
  const [date, setDate] = useState(today);
  const [time, setTime] = useState("10:00");
  const [address, setAddress] = useState("");
  const [notes, setNotes] = useState("");
  const [hours, setHours] = useState(2);
  const [pkg, setPkg] = useState<ServicePackage | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const { data: packages = [] } = usePackages(pro?.id);

  if (!pro) return null;
  const total = pkg ? Number(pkg.price) : pro.rate * hours;
  const duration = pkg ? pkg.duration_minutes : hours * 60;

  const split = computePaymentSplit(total);
  const payToken = useServerFn(createTokenCheckout);

  const confirm = async () => {
    if (!user) {
      toast.error("Please sign in to book");
      onOpenChange(false);
      onLogin();
      return;
    }
    if (!address.trim()) return toast.error("Please enter your address");
    setSubmitting(true);
    const { data: inserted, error } = await supabase.from("bookings").insert({
      customer_id: user.id,
      professional_id: pro.id,
      category: pro.category,
      date,
      time,
      address: address.trim(),
      notes: notes.trim() || null,
      price: split.price,
      token_amount: split.token_amount,
      remaining_amount: split.remaining_amount,
      platform_fee: split.platform_fee,
      payment_status: "pending",
      status: "pending",
      package_id: pkg?.id ?? null,
      duration_minutes: duration,
    }).select("id").single();
    if (error || !inserted) {
      setSubmitting(false);
      return toast.error(error?.message ?? "Could not create booking");
    }
    await supabase.from("notifications").insert({
      user_id: user.id,
      type: "booking_created",
      title: "Booking pending payment",
      body: `Pay ₹${split.token_amount} token to confirm your booking with ${pro.name}.`,
    });
    try {
      const { url } = await payToken({
        data: { booking_id: inserted.id, origin: window.location.origin },
      });
      window.location.href = url;
    } catch (e) {
      setSubmitting(false);
      toast.error(e instanceof Error ? e.message : "Payment session failed");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg rounded-3xl p-0 overflow-hidden">
        <div className="p-6 bg-gradient-soft border-b border-border">
          <DialogHeader>
            <DialogTitle className="text-xl">Book a service</DialogTitle>
          </DialogHeader>
          <div className="mt-3 flex items-center gap-3">
            {pro.photo_url ? (
              <img src={pro.photo_url} alt={pro.name} className="w-12 h-12 rounded-2xl object-cover" />
            ) : (
              <div className="w-12 h-12 rounded-2xl bg-gradient-primary text-primary-foreground grid place-items-center font-bold">
                {pro.name.charAt(0).toUpperCase()}
              </div>
            )}
            <div>
              <p className="font-semibold">{pro.name}</p>
              <p className="text-xs text-muted-foreground capitalize">
                {pro.category} · {pro.city}
              </p>
            </div>
          </div>
        </div>

        <div className="p-6 space-y-4 max-h-[65vh] overflow-y-auto">
          {packages.length > 0 && (
            <div>
              <Label className="text-xs">Choose a package</Label>
              <div className="mt-2">
                <PackageCards packages={packages} selectedId={pkg?.id} onSelect={setPkg} />
              </div>
              <button
                type="button"
                onClick={() => setPkg(null)}
                className={`mt-2 text-[11px] underline ${
                  pkg ? "text-muted-foreground" : "text-primary font-semibold"
                }`}
              >
                Or pay hourly →
              </button>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs flex items-center gap-1">
                <Calendar className="w-3 h-3" /> Date
              </Label>
              <Input type="date" min={today} value={date} onChange={(e) => setDate(e.target.value)} className="rounded-xl h-11 mt-1" />
            </div>
            {!pkg && (
              <div>
                <Label className="text-xs flex items-center gap-1">
                  <Clock className="w-3 h-3" /> Hours
                </Label>
                <Input type="number" min={1} max={8} value={hours} onChange={(e) => setHours(Math.max(1, +e.target.value))} className="rounded-xl h-11 mt-1" />
              </div>
            )}
          </div>

          <div>
            <Label className="text-xs">Time slot</Label>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 mt-1">
              {TIMES.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTime(t)}
                  className={`py-2 text-sm rounded-xl border transition ${
                    time === t
                      ? "bg-primary text-primary-foreground border-primary shadow-soft"
                      : "border-border hover:border-primary/40 hover:bg-secondary"
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          <div>
            <Label className="text-xs flex items-center gap-1">
              <MapPin className="w-3 h-3" /> Address
            </Label>
            <Input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Street, area, city" className="rounded-xl h-11 mt-1" maxLength={300} />
          </div>

          <div>
            <Label className="text-xs">Notes (optional)</Label>
            <Textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Any specific instructions?" className="rounded-xl mt-1" maxLength={500} />
          </div>

          <div className="rounded-2xl border border-primary/20 bg-gradient-to-br from-primary/5 to-transparent p-4 space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Service</span>
              <span>₹{split.price.toLocaleString()}</span>
            </div>
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>Platform fee (incl.)</span>
              <span>₹{split.platform_fee}</span>
            </div>
            <div className="border-t border-border pt-2 flex justify-between font-bold text-primary">
              <span className="flex items-center gap-1.5"><Lock className="w-3.5 h-3.5"/> Token to pay now</span>
              <span className="text-lg">₹{split.token_amount.toLocaleString()}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Remaining after service</span>
              <span className="font-semibold">₹{split.remaining_amount.toLocaleString()}</span>
            </div>
            <div className="flex items-center gap-1.5 pt-1 text-[11px] text-muted-foreground">
              <ShieldCheck className="w-3 h-3 text-success" /> Secure payment · Refundable if pro declines
            </div>
          </div>
        </div>

        <div className="p-6 pt-0">
          <Button
            onClick={confirm}
            disabled={submitting}
            className="w-full h-12 rounded-xl bg-gradient-primary text-primary-foreground shadow-soft hover:shadow-float transition-all"
          >
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <CreditCard className="w-4 h-4" />}
            {submitting ? "Redirecting to payment…" : `Pay token ₹${split.token_amount} & confirm`}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
