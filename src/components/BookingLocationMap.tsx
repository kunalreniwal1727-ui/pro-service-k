import { useEffect, useRef, useState } from "react";
import type { CircleMarker, LatLngExpression, Map as LeafletMapInstance } from "leaflet";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";

type BookingLocationMapProps = {
  bookingId: string;
  professionalId: string;
  viewer: "customer" | "professional";
};

type BookingMapLocation = {
  latitude: number;
  longitude: number;
  updatedAt: string;
};

export function BookingLocationMap({ bookingId, professionalId, viewer }: BookingLocationMapProps) {
  const queryClient = useQueryClient();
  const queryKey = ["booking-map-location", viewer, bookingId, professionalId] as const;
  const location = useQuery({
    queryKey,
    queryFn: async (): Promise<BookingMapLocation | null> => {
      if (viewer === "customer") {
        const { data, error } = await supabase
          .from("professional_live_locations")
          .select("latitude,longitude,updated_at")
          .eq("professional_id", professionalId)
          .maybeSingle();
        if (error) throw error;
        return data ? { latitude: data.latitude, longitude: data.longitude, updatedAt: data.updated_at } : null;
      }

      const { data, error } = await supabase
        .from("booking_location_snapshots")
        .select("latitude,longitude,created_at")
        .eq("booking_id", bookingId)
        .maybeSingle();
      if (error) throw error;
      return data ? { latitude: data.latitude, longitude: data.longitude, updatedAt: data.created_at } : null;
    },
    refetchInterval: viewer === "customer" ? 30_000 : false,
  });

  useEffect(() => {
    if (viewer !== "customer") return;
    const channel = supabase
      .channel(`booking-map-location-${bookingId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "professional_live_locations", filter: `professional_id=eq.${professionalId}` },
        () => { void queryClient.invalidateQueries({ queryKey: ["booking-map-location", "customer", bookingId, professionalId] }); },
      )
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [bookingId, professionalId, queryClient, viewer]);

  if (location.isLoading) {
    return <div role="status" className="flex items-center gap-2 border-t border-border pt-3 text-xs text-muted-foreground"><MapPin className="h-4 w-4 animate-pulse text-primary" />Loading shared map…</div>;
  }

  if (location.isError) {
    return (
      <div role="alert" className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3 text-xs text-muted-foreground">
        <span>The shared map couldn’t be loaded. The service address is still available above.</span>
        <Button type="button" variant="outline" size="sm" onClick={() => { void location.refetch(); }}>Try again</Button>
      </div>
    );
  }

  if (!location.data) {
    if (viewer === "customer") return null;
    return <p className="border-t border-border pt-3 text-xs text-muted-foreground">No GPS pin was shared for this booking. Use the service address above.</p>;
  }

  const heading = viewer === "customer" ? "Professional’s shared live location" : "Customer’s shared service pin";
  const timestamp = Date.parse(location.data.updatedAt);
  const secondsAgo = Number.isFinite(timestamp) ? Math.max(0, Math.floor((Date.now() - timestamp) / 1000)) : null;
  const freshness = secondsAgo === null
    ? "Location time unavailable"
    : secondsAgo < 60
      ? `Updated ${secondsAgo} sec ago`
      : `Updated about ${Math.floor(secondsAgo / 60)} min ago`;

  return (
    <div className="space-y-2 border-t border-border pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <p className="font-semibold text-foreground">{heading}</p>
        <p className="text-muted-foreground">{freshness}</p>
      </div>
      <LeafletMapCanvas location={location.data} label={heading} />
    </div>
  );
}

function LeafletMapCanvas({ location, label }: { location: BookingMapLocation; label: string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMapInstance | null>(null);
  const markerRef = useRef<CircleMarker | null>(null);
  const currentLocationRef = useRef(location);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    currentLocationRef.current = location;
    const map = mapRef.current;
    const marker = markerRef.current;
    if (!map || !marker) return;
    const point: LatLngExpression = [location.latitude, location.longitude];
    marker.setLatLng(point);
    map.panTo(point, { animate: false });
  }, [location.latitude, location.longitude]);

  useEffect(() => {
    let disposed = false;
    let createdMap: LeafletMapInstance | null = null;

    const mountMap = async () => {
      try {
        const leaflet = await import("leaflet");
        const container = containerRef.current;
        if (disposed || !container) return;

        const initialLocation = currentLocationRef.current;
        const point: LatLngExpression = [initialLocation.latitude, initialLocation.longitude];
        const map = leaflet.map(container, { scrollWheelZoom: false }).setView(point, 15);
        const primary = getComputedStyle(document.documentElement).getPropertyValue("--primary").trim() || "currentColor";
        leaflet.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
          maxZoom: 19,
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>',
        }).addTo(map);
        const marker = leaflet.circleMarker(point, {
          radius: 9,
          color: primary,
          fillColor: primary,
          fillOpacity: 0.85,
          weight: 3,
        }).addTo(map);
        marker.bindTooltip(label, { direction: "top", offset: [0, -8] });
        mapRef.current = map;
        markerRef.current = marker;
        createdMap = map;
        window.requestAnimationFrame(() => {
          if (!disposed) map.invalidateSize();
        });
      } catch {
        if (!disposed) setLoadFailed(true);
      }
    };

    void mountMap();
    return () => {
      disposed = true;
      createdMap?.remove();
      if (mapRef.current === createdMap) mapRef.current = null;
      markerRef.current = null;
    };
  }, [label]);

  return (
    <div className="booking-location-map relative h-64 w-full overflow-hidden rounded-md border border-border bg-muted sm:h-72" role="application" aria-label={label}>
      <div ref={containerRef} className="h-full w-full" />
      {loadFailed && <div role="alert" className="absolute inset-0 grid place-items-center bg-muted px-4 text-center text-xs text-muted-foreground">The map couldn’t be loaded. The service address is still available above.</div>}
    </div>
  );
}