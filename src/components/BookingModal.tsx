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
import { Calendar, CheckCircle2, Clock, MapPin, Loader2, ShieldCheck, BookmarkPlus } from "lucide-react";
import { usePackages, PackageCards } from "./Packages";
import { RewardPicker } from "./RewardsWallet";
import { rewardIsAvailable, useRewards } from "@/lib/rewards";
import { useQueryClient } from "@tanstack/react-query";
import { requestCurrentLocation, useSavedLocations } from "@/lib/location";
import { Trash2 } from "lucide-react";

const TIMES = ["09:00", "10:00", "11:00", "12:00", "14:00", "15:00", "16:00", "17:00", "18:00"];

function localDate(date: Date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

export function BookingModal({
  pro,
  open,
  onOpenChange,
  onLogin,
  onBooked,
  initialBooking,
  requestType = "standard",
}: {
  pro: ProfessionalSummary | null;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onLogin: () => void;
  onBooked?: () => void;
  initialBooking?: RebookingDefaults | null;
  requestType?: "standard" | "quick";
}) {
  const { user } = useAuth();
  const today = localDate(new Date());
  const [date, setDate] = useState(initialBooking?.date && initialBooking.date >= today ? initialBooking.date : today);
  const [time, setTime] = useState(initialBooking?.time ?? "10:00");
  const [address, setAddress] = useState(initialBooking?.address ?? "");
  const [notes, setNotes] = useState(initialBooking?.notes ?? "");
  const [hours, setHours] = useState(Math.min(8, Math.max(1, Math.ceil((initialBooking?.durationMinutes ?? 120) / 60))));
  const [pkg, setPkg] = useState<ServicePackage | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submittedBookingId, setSubmittedBookingId] = useState<string | null>(null);
  const [selectedLocationId, setSelectedLocationId] = useState("");
  const [locationLabel, setLocationLabel] = useState("Home");
  const [locationCity, setLocationCity] = useState("");
  const [savingLocation, setSavingLocation] = useState(false);
  const { data: packages = [], isLoading: packagesLoading, isError: packagesError, refetch: refetchPackages } = usePackages(pro?.id);
  const { data: savedLocations = [], isLoading: locationsLoading, isError: locationsError } = useSavedLocations(user?.id);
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
    setSelectedLocationId("");
    setLocationLabel("Home");
    setLocationCity("");
    requestId.current = null;
  }, [pro?.id, open, initialBooking?.bookingId, today]);
  useEffect(() => {
    if (!open || !initialBooking?.packageId || packages.length === 0) return;
    const previousPackage = packages.find((servicePackage) => servicePackage.id === initialBooking.packageId);
    if (previousPackage) setPkg(previousPackage);
  }, [open, initialBooking?.bookingId, initialBooking?.packageId, packages]);

  useEffect(() => {
    if (!open || !user?.id || selectedLocationId || address.trim()) return;
    const preferred = savedLocations.find((location) => location.is_default) ?? savedLocations[0];
    if (preferred) {
      setSelectedLocationId(preferred.id);
      setAddress(preferred.address);
      setLocationCity(preferred.city);
    }
  }, [open, user?.id, selectedLocationId, address, savedLocations]);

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

  const selectedLocation = savedLocations.find((location) => location.id === selectedLocationId);

  const saveCurrentAddress = async (includeGps: boolean) => {
    if (!user?.id || !address.trim()) return toast.error("Enter a service address first.");
    if (!locationCity.trim()) return toast.error("Enter the city for this saved address.");
    setSavingLocation(true);
    try {
      const coords = includeGps ? await requestCurrentLocation() : null;
      const { data, error } = await supabase.from("customer_saved_locations").insert({
        user_id: user.id,
        label: locationLabel.trim() || "Home",
        address: address.trim(),
        city: locationCity.trim(),
        latitude: coords?.latitude ?? null,
        longitude: coords?.longitude ?? null,
        accuracy_m: coords?.accuracy_m ?? null,
        is_default: savedLocations.length === 0,
      }).select("id").single();
      if (error) throw error;
      setSelectedLocationId(data.id);
      await qc.invalidateQueries({ queryKey: ["saved-locations", user.id] });
      toast.success(includeGps ? "Address saved with current location." : "Address saved.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Location couldn’t be saved.");
    } finally {
      setSavingLocation(false);
    }
  };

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
    if (requestType === "quick" && (!selectedLocation || selectedLocation.latitude === null || selectedLocation.longitude === null)) {
      return toast.error("Quick Service needs a saved address with current GPS coordinates.");
    }
    setSubmitting(true);
    requestId.current ??= crypto.randomUUID();
    const quickTime = new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false });
    const { data: inserted, error } = await supabase.rpc("create_reward_booking", { _input: {
      request_id: requestId.current, professional_id: pro.id, date: requestType === "quick" ? today : date, time: requestType === "quick" ? quickTime : time,
      address: address.trim(), notes: notes.trim() || null,
      package_id: pkg?.id ?? null, duration_minutes: duration,
      option_id: chosenReward?.id ?? null,
      customer_location_id: selectedLocationId || null,
      request_type: requestType,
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
      <DialogContent className="flex max-h-[90dvh] flex-col overflow-hidden rounded-lg p-0 sm:max-w-lg">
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
        <div className="shrink-0 border-b border-border bg-sage p-6">
          <DialogHeader>
              <DialogTitle className="text-xl">{requestType === "quick" ? "Quick Service request" : "Book a service"}</DialogTitle>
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

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-6">
          {requestType === "quick" && <p className="border-y border-primary/20 bg-sage px-3 py-2 text-xs text-primary">This sends an immediate request to an eligible professional. It is not an arrival-time promise.</p>}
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

          {requestType === "standard" && <div className="grid grid-cols-2 gap-3">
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
          </div>}

          {requestType === "standard" && <div>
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
          </div>}

          <div>
            <Label className="text-xs flex items-center gap-1">
              <MapPin className="w-3 h-3" /> Address
            </Label>
            <Input value={address} onChange={(e) => { setAddress(e.target.value); setSelectedLocationId(""); }} placeholder="Street, area, city" className="rounded-lg h-11 mt-1" maxLength={300} />
          </div>

          {user && <div className="space-y-3 border-y border-border py-3">
            {locationsError ? <p role="status" className="text-xs text-muted-foreground">Saved addresses couldn’t be loaded; you can still enter the address manually.</p> : savedLocations.length > 0 && <label className="block text-xs font-semibold">Saved service address
              <select value={selectedLocationId} onChange={(event) => { const next = savedLocations.find((location) => location.id === event.target.value); setSelectedLocationId(event.target.value); if (next) { setAddress(next.address); setLocationCity(next.city); setLocationLabel(next.label); } }} className="mt-1 h-10 w-full rounded-md border border-input bg-surface px-3 text-sm">
                <option value="">Enter address manually</option>
                {savedLocations.map((location) => <option key={location.id} value={location.id}>{location.label} · {location.address}</option>)}
              </select>
            </label>}
            {requestType === "quick" && selectedLocation?.latitude === null && <p className="text-xs text-muted-foreground">This saved address has no GPS coordinates. Save the address with your current location for Quick Service.</p>}
            <div className="grid gap-2 sm:grid-cols-2"><label className="block text-xs font-semibold">Address label<Input value={locationLabel} onChange={(event) => setLocationLabel(event.target.value)} maxLength={40} className="mt-1 h-10" /></label><label className="block text-xs font-semibold">City<Input value={locationCity} onChange={(event) => { setLocationCity(event.target.value); setSelectedLocationId(""); }} maxLength={80} className="mt-1 h-10" /></label></div>
            <div className="flex flex-wrap gap-2"><Button type="button" variant="outline" onClick={() => void saveCurrentAddress(false)} disabled={savingLocation || locationsLoading || !address.trim()}>{savingLocation ? <Loader2 className="h-4 w-4 animate-spin" /> : <BookmarkPlus className="h-4 w-4" />}Save address</Button><Button type="button" variant="outline" onClick={() => void saveCurrentAddress(true)} disabled={savingLocation || locationsLoading || !address.trim()}><MapPin className="h-4 w-4" />Save with current GPS</Button>{selectedLocation && <Button type="button" variant="ghost" aria-label="Remove saved address" title="Remove saved address" disabled={savingLocation} onClick={async () => { const { error } = await supabase.from("customer_saved_locations").delete().eq("id", selectedLocation.id); if (error) return toast.error(error.message); setSelectedLocationId(""); await qc.invalidateQueries({ queryKey: ["saved-locations", user.id] }); toast.success("Saved address removed."); }}><Trash2 className="h-4 w-4" />Remove</Button>}</div>
            {requestType === "quick" && <p className="text-xs text-muted-foreground">Quick Service uses a fresh, consented GPS location to check approximate distance; you can still book manually without it.</p>}
          </div>}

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

        <div className="shrink-0 p-6 pt-0">
          <Button
            onClick={confirm}
            disabled={submitting || Boolean(initialBooking?.packageId && packagesError)}
            className="w-full h-12 rounded-lg bg-primary text-primary-foreground shadow-soft hover:shadow-float transition-all"
          >
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
            {submitting ? "Requesting booking…" : requestType === "quick" ? "Send Quick Service request" : "Book service"}
          </Button>
        </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
