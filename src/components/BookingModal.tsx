import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { type ProfessionalSummary, type RebookingDefaults, type ServicePackage } from "@/lib/types";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Calendar, CheckCircle2, Clock, MapPin, Loader2, ShieldCheck } from "lucide-react";
import { usePackages, PackageCards } from "./Packages";
import { RewardPicker } from "./RewardsWallet";
import { rewardIsAvailable, useRewards } from "@/lib/rewards";
import { useQueryClient } from "@tanstack/react-query";

const TIMES = ["09:00", "10:00", "11:00", "12:00", "14:00", "15:00", "16:00", "17:00", "18:00"];

export function BookingModal({
  pro,
  open,
  onOpenChange,
  onLogin,
  onBooked,
  initialBooking,
}: {
  pro: ProfessionalSummary | null;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onLogin: () => void;
  onBooked?: () => void;
  initialBooking?: RebookingDefaults | null;
}) {
  const { user } = useAuth();
  const today = new Date().toISOString().slice(0, 10);
  const [date, setDate] = useState(initialBooking?.date && initialBooking.date >= today ? initialBooking.date : today);
  const [time, setTime] = useState(initialBooking?.time ?? "10:00");
  const [address, setAddress] = useState(initialBooking?.address ?? "");
  const [notes, setNotes] = useState(initialBooking?.notes ?? "");
  const [hours, setHours] = useState(Math.min(8, Math.max(1, Math.ceil((initialBooking?.durationMinutes ?? 120) / 60))));
  const [pkg, setPkg] = useState<ServicePackage | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submittedBookingId, setSubmittedBookingId] = useState<string | null>(null);
  const { data: packages = [], isLoading: packagesLoading, isError: packagesError, refetch: refetchPackages } = usePackages(pro?.id);
  const [rewardId, setRewardId] = useState("");
  const requestId = useRef<string | null>(null);
  const qc = useQueryClient();
  const { data: rewards } = useRewards(user?.id, open);
  useEffect(() => {
    if (!open) return;
    setDate(initialBooking?.date && initialBooking.date >= today ? initialBooking.date : today);
    setTime(initialBooking?.time ?? "10:00");
    setAddress(initialBooking?.address ?? "");
    setNotes(initialBooking?.notes ?? "");
    setHours(Math.min(8, Math.max(1, Math.ceil((initialBooking?.durationMinutes ?? 120) / 60))));
    setPkg(null);
    setRewardId("");
    setSubmittedBookingId(null);
    requestId.current = null;
  }, [pro?.id, open, initialBooking?.bookingId, today]);
  useEffect(() => {
    if (!open || !initialBooking?.packageId || packages.length === 0) return;
    const previousPackage = packages.find((servicePackage) => servicePackage.id === initialBooking.packageId);
    if (previousPackage) setPkg(previousPackage);
  }, [open, initialBooking?.bookingId, initialBooking?.packageId, packages]);

  if (!pro) return null;
  const totalCost = Math.max(0, Math.round(pkg ? Number(pkg.price) : pro.rate * hours));
  const duration = pkg ? pkg.duration_minutes : hours * 60;
  const platformFee = Math.round(totalCost * 0.05);
  const option = rewards?.config.options.find(o => o.id === rewardId);
  const chosenReward = option && rewards?.config.enabled && !rewards.account.suspended && rewards.account.debt_points === 0 && rewardIsAvailable(option, rewards.account.balance, totalCost) ? option : null;
  const discount = chosenReward?.discount ?? 0;
  const previousPackageUnavailable = Boolean(
    initialBooking?.packageId &&
    !packagesLoading &&
    !packagesError &&
    !packages.some((servicePackage) => servicePackage.id === initialBooking.packageId),
  );

  const confirm = async () => {
    if (!user) {
      toast.error("Please sign in to book");
      onLogin();
      onOpenChange(false);
      return;
    }
    if (initialBooking?.packageId && packagesError) {
      toast.error("Could not verify whether your previous package is still available. Try again.");
      return;
    }
    if (!address.trim()) return toast.error("Please enter your address");
    setSubmitting(true);
    requestId.current ??= crypto.randomUUID();
    const { data: inserted, error } = await supabase.rpc("create_reward_booking", { _input: {
      request_id: requestId.current, professional_id: pro.id, date, time,
      address: address.trim(), notes: notes.trim() || null,
      package_id: pkg?.id ?? null, duration_minutes: duration,
      option_id: chosenReward?.id ?? null,
    } });
    setSubmitting(false);
    if (error || !inserted) {
      return toast.error(error?.message ?? "Could not create booking");
    }
    if (typeof inserted !== "object" || inserted === null || Array.isArray(inserted)) {
      return toast.error("The booking request was created, but its reference couldn’t be loaded.");
    }
    const insertedId = inserted["id"];
    if (typeof insertedId !== "string") {
      return toast.error("The booking request was created, but its reference couldn’t be loaded.");
    }
    qc.invalidateQueries({ queryKey: ["rewards"] });
    qc.invalidateQueries({ queryKey: ["bookings"] });
    if (discount > 0) toast.success(`Reward applied successfully. You saved ₹${discount} on this booking.`);
    setSubmittedBookingId(insertedId);
    toast.success("Booking request sent.");
    onBooked?.();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg rounded-lg p-0 overflow-hidden">
        {submittedBookingId ? (
          <div className="space-y-5 p-6">
            <DialogHeader>
              <DialogTitle className="text-xl">Booking request sent</DialogTitle>
            </DialogHeader>
            <div className="flex items-start gap-3 border-y border-border py-5">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
              <div>
                <p className="font-semibold">Your booking record is saved.</p>
                <p className="mt-1 text-sm text-muted-foreground">The professional will confirm the request. Updates and booking support are available from your dashboard.</p>
              </div>
            </div>
            <p className="break-all font-mono text-xs text-muted-foreground">Booking reference · {submittedBookingId}</p>
            <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
              <Button variant="outline" onClick={() => onOpenChange(false)}>Done</Button>
              <Button asChild><Link to="/dashboard">View dashboard</Link></Button>
            </div>
          </div>
        ) : (
          <>
        <div className="p-6 bg-sage border-b border-border">
          <DialogHeader>
            <DialogTitle className="text-xl">Book a service</DialogTitle>
          </DialogHeader>
          <div className="mt-3 flex items-center gap-3">
            {pro.photo_url ? (
              <img src={pro.photo_url} alt={pro.name} className="w-12 h-12 rounded-lg object-cover" />
            ) : (
              <div className="w-12 h-12 rounded-lg bg-primary text-primary-foreground grid place-items-center font-bold">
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
          {packagesError && (
            <div role="alert" className="flex flex-wrap items-center justify-between gap-3 border-y border-border py-3">
              <p className="text-sm text-muted-foreground">
                {initialBooking?.packageId
                  ? "Your previous package couldn’t be checked."
                  : "Service packages couldn’t be loaded; hourly booking is available."}
              </p>
              <Button type="button" variant="outline" onClick={() => { void refetchPackages(); }}>Try again</Button>
            </div>
          )}
          {previousPackageUnavailable && (
            <p className="border-y border-border py-3 text-sm text-muted-foreground">
              Your previous package is no longer offered. Choose another package or book hourly.
            </p>
          )}
          {packages.length > 0 && (
            <div>
              <Label className="text-xs">Choose a package</Label>
              <div className="mt-2">
                <PackageCards packages={packages} selectedId={pkg?.id} onSelect={setPkg} />
              </div>
              <Button variant="ghost"
                type="button"
                onClick={() => setPkg(null)}
                className={`mt-2 text-[11px] underline ${
                  pkg ? "text-muted-foreground" : "text-primary font-semibold"
                }`}
              >
                Or pay hourly →
              </Button>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs flex items-center gap-1">
                <Calendar className="w-3 h-3" /> Date
              </Label>
              <Input type="date" min={today} value={date} onChange={(e) => setDate(e.target.value)} className="rounded-lg h-11 mt-1" />
            </div>
            {!pkg && (
              <div>
                <Label className="text-xs flex items-center gap-1">
                  <Clock className="w-3 h-3" /> Hours
                </Label>
                <Input type="number" min={1} max={8} value={hours} onChange={(e) => setHours(Math.max(1, +e.target.value))} className="rounded-lg h-11 mt-1" />
              </div>
            )}
          </div>

          <div>
            <Label className="text-xs">Time slot</Label>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 mt-1">
              {TIMES.map((t) => (
                <Button variant="ghost"
                  key={t}
                  type="button"
                  onClick={() => setTime(t)}
                  className={`py-2 text-sm rounded-lg border transition ${
                    time === t
                      ? "bg-primary text-primary-foreground border-primary shadow-soft"
                      : "border-border hover:border-primary/40 hover:bg-secondary"
                  }`}
                >
                  {t}
                </Button>
              ))}
            </div>
          </div>

          <div>
            <Label className="text-xs flex items-center gap-1">
              <MapPin className="w-3 h-3" /> Address
            </Label>
            <Input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Street, area, city" className="rounded-lg h-11 mt-1" maxLength={300} />
          </div>

          <div>
            <Label className="text-xs">Notes (optional)</Label>
            <Textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Any specific instructions?" className="rounded-lg mt-1" maxLength={500} />
          </div>

          <RewardPicker value={chosenReward?.id ?? ""} onChange={setRewardId} bookingValue={totalCost} enabled={open} />
          <p className="text-xs text-muted-foreground">Book here to keep your service history, eligible rewards, and booking support together.</p>
          <div className="rounded-lg border border-primary/20 bg-sage p-4 space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Service</span>
              <span>₹{totalCost.toLocaleString()}</span>
            </div>
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>Platform fee (incl.)</span>
              <span>₹{platformFee}</span>
            </div>
            {discount > 0 && <div className="flex justify-between gap-3 text-sm text-primary"><span>Reward discount ({chosenReward?.points} pts)</span><span>−₹{discount}</span></div>}
            <div className="border-t border-border pt-2 flex justify-between font-bold text-primary">
              <span>Pay after service</span>
              <span className="text-lg">₹{(totalCost - discount).toLocaleString()}</span>
            </div>
          </div>
        </div>

        <div className="p-6 pt-0">
          <Button
            onClick={confirm}
            disabled={submitting || Boolean(initialBooking?.packageId && packagesError)}
            className="w-full h-12 rounded-lg bg-primary text-primary-foreground shadow-soft hover:shadow-float transition-all"
          >
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
            {submitting ? "Requesting booking…" : "Book service"}
          </Button>
        </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
