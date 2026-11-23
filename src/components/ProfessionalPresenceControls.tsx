import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, MapPin, Wifi } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { supabase } from "@/integrations/supabase/client";
import { requestCurrentLocation } from "@/lib/location";
import { toast } from "sonner";

type PresenceRecord = {
  id: string;
  is_online: boolean;
  online_until: string | null;
  quick_service_enabled: boolean;
  location_sharing_enabled: boolean;
  available: boolean;
};

export function ProfessionalPresenceControls({ record, userId, hidden = false }: { record: PresenceRecord; userId: string; hidden?: boolean }) {
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [clock, setClock] = useState(Date.now());
  const lastError = useRef("");
  const isOnline = record.is_online && Boolean(record.online_until) && Date.parse(record.online_until ?? "") > clock;

  useEffect(() => {
    const timer = window.setInterval(() => setClock(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!isOnline || !userId) return;
    let disposed = false;
    let refreshing = false;
    const refresh = async () => {
      if (disposed || refreshing || document.visibilityState !== "visible") return;
      refreshing = true;
      try {
        const coords = record.location_sharing_enabled ? await requestCurrentLocation() : null;
        if (disposed) return;
        const locationArgs = coords ? {
          _latitude: coords.latitude,
          _longitude: coords.longitude,
          ...(coords.accuracy_m === null ? {} : { _accuracy_m: coords.accuracy_m }),
        } : {};
        const { error } = await supabase.rpc("refresh_my_professional_presence", locationArgs);
        if (error) throw error;
        lastError.current = "";
        void queryClient.invalidateQueries({ queryKey: ["my-pro-record", userId] });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Your Online status couldn’t be refreshed.";
        if (record.location_sharing_enabled) {
          const { error: updateError } = await supabase.rpc("set_my_professional_presence", {
            _online: true,
            _quick_service_enabled: false,
            _location_sharing_enabled: false,
          });
          if (!updateError) void queryClient.invalidateQueries({ queryKey: ["my-pro-record", userId] });
        }
        if (lastError.current !== message) toast.error(message);
        lastError.current = message;
      } finally {
        refreshing = false;
      }
    };
    const onVisibility = () => { if (document.visibilityState === "visible") void refresh(); };
    const timer = window.setInterval(() => { void refresh(); }, 60000);
    document.addEventListener("visibilitychange", onVisibility);
    void refresh();
    return () => {
      disposed = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [isOnline, record.location_sharing_enabled, userId, queryClient]);

  if (hidden) return null;

  const updatePresence = async (next: { online: boolean; quick: boolean; sharing: boolean }) => {
    setBusy(true);
    const { error } = await supabase.rpc("set_my_professional_presence", {
      _online: next.online,
      _quick_service_enabled: next.quick,
      _location_sharing_enabled: next.sharing,
    });
    setBusy(false);
    if (error) return toast.error(error.message);
    await queryClient.invalidateQueries({ queryKey: ["my-pro-record", userId] });
    toast.success(next.online ? "Online settings updated." : "You’re now Offline.");
  };

  const enableSharing = async (enabled: boolean) => {
    if (!enabled) {
      await updatePresence({ online: isOnline, quick: record.quick_service_enabled, sharing: false });
      return;
    }
    setBusy(true);
    try {
      await requestCurrentLocation();
      const { error } = await supabase.rpc("set_my_professional_presence", {
        _online: true,
        _quick_service_enabled: record.quick_service_enabled,
        _location_sharing_enabled: true,
      });
      if (error) throw error;
      await queryClient.invalidateQueries({ queryKey: ["my-pro-record", userId] });
      toast.success("Location sharing is on while you’re Online.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Location sharing couldn’t be enabled.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="space-y-4 border-y border-border py-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center bg-sage text-primary"><Wifi className="h-5 w-5" /></span><div><h2 className="font-bold">Work availability</h2><p className="text-xs text-muted-foreground">{isOnline ? "Online status is active while this page is open." : "You’re not currently visible as Online."}</p></div></div>
        {busy && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="flex min-w-0 items-center justify-between gap-3 border border-border px-3 py-3 text-sm"><span>Online</span><Switch checked={isOnline} disabled={busy} onCheckedChange={(checked) => void updatePresence({ online: checked, quick: checked && record.available ? record.quick_service_enabled : false, sharing: checked && record.location_sharing_enabled })} /></label>
        <label className="flex min-w-0 items-center justify-between gap-3 border border-border px-3 py-3 text-sm"><span>Quick Service</span><Switch checked={isOnline && record.quick_service_enabled} disabled={busy || !isOnline || !record.available} onCheckedChange={(checked) => void updatePresence({ online: true, quick: checked, sharing: record.location_sharing_enabled })} /></label>
        <label className="flex min-w-0 items-center justify-between gap-3 border border-border px-3 py-3 text-sm"><span>Share location</span><Switch checked={isOnline && record.location_sharing_enabled} disabled={busy || !isOnline} onCheckedChange={(checked) => void enableSharing(checked)} /></label>
      </div>
      <p className="flex items-start gap-2 text-xs text-muted-foreground"><MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />Precise location is shared only with the assigned customer after a booking is accepted. Tracking stops when you go Offline or location sharing is turned off.</p>
      {!record.available && <p className="text-xs text-muted-foreground">Turn on booking availability in your profile before enabling Quick Service.</p>}
      {record.is_online && !isOnline && <Button size="sm" variant="outline" disabled={busy} onClick={() => void updatePresence({ online: true, quick: record.quick_service_enabled && record.available, sharing: record.location_sharing_enabled })}>Refresh Online status</Button>}
    </section>
  );
}