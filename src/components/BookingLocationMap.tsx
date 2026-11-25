import { useEffect, useMemo, useRef, useState } from "react";
import type { CircleMarker, LatLngExpression, Map as LeafletMapInstance, Polyline } from "leaflet";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, MapPin, Navigation, Route } from "lucide-react";
import { Button } from "@/components/ui/button";
import { requestCurrentLocation, type Coordinates } from "@/lib/location";
import { supabase } from "@/integrations/supabase/client";

type BookingLocationMapProps = {
  bookingId: string;
  professionalId: string;
  viewer: "customer" | "professional";
  address?: string;
};

type BookingMapLocation = {
  latitude: number;
  longitude: number;
  updatedAt: string;
};

type MapPoint = Pick<Coordinates, "latitude" | "longitude">;

type RoutePath = {
  geometry: Array<[number, number]>;
  distanceMeters: number;
  durationSeconds: number;
};

type OsrmRouteResponse = {
  code?: string;
  routes?: Array<{
    distance: number;
    duration: number;
    geometry: { coordinates: number[][] };
  }>;
};

function coordinatesFromPosition(position: GeolocationPosition): Coordinates {
  return {
    latitude: position.coords.latitude,
    longitude: position.coords.longitude,
    accuracy_m: Number.isFinite(position.coords.accuracy) ? position.coords.accuracy : null,
  };
}

async function getDrivingRoute(start: Coordinates, destination: BookingMapLocation): Promise<RoutePath> {
  const path = `${start.longitude},${start.latitude};${destination.longitude},${destination.latitude}`;
  const response = await fetch(
    `https://router.project-osrm.org/route/v1/driving/${path}?overview=full&geometries=geojson`,
    { headers: { Accept: "application/json" } },
  );
  if (!response.ok) throw new Error("The free route service is temporarily unavailable.");

  const result = await response.json() as OsrmRouteResponse;
  const route = result.routes?.[0];
  if (result.code !== "Ok" || !route || !Number.isFinite(route.distance) || !Number.isFinite(route.duration)) {
    throw new Error("No reliable driving route was found for these locations.");
  }

  const geometry = route.geometry.coordinates.flatMap((coordinate) => {
    const longitude = coordinate[0];
    const latitude = coordinate[1];
    return typeof longitude === "number" && Number.isFinite(longitude) &&
      typeof latitude === "number" && Number.isFinite(latitude)
      ? [[latitude, longitude] as [number, number]]
      : [];
  });
  if (geometry.length < 2) throw new Error("The route service returned incomplete directions.");

  return { geometry, distanceMeters: route.distance, durationSeconds: route.duration };
}

function googleMapsDirectionsUrl(
  origin: Coordinates | null,
  destination: BookingMapLocation | null,
  address: string,
) {
  const destinationText = destination
    ? `${destination.latitude},${destination.longitude}`
    : address.trim();
  const params = new URLSearchParams({ api: "1", destination: destinationText, travelmode: "driving" });
  if (origin) params.set("origin", `${origin.latitude},${origin.longitude}`);
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

export function BookingLocationMap({ bookingId, professionalId, viewer, address = "" }: BookingLocationMapProps) {
  const queryClient = useQueryClient();
  const queryKey = ["booking-map-location", viewer, bookingId, professionalId] as const;
  const professionalLocationQueryKey = useMemo(
    () => ["professional-map-live-location", professionalId, bookingId] as const,
    [bookingId, professionalId],
  );
  const [mapOpen, setMapOpen] = useState(viewer === "customer");
  const [professionalLocation, setProfessionalLocation] = useState<Coordinates | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsMessage, setGpsMessage] = useState("");
  const [route, setRoute] = useState<RoutePath | null>(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeMessage, setRouteMessage] = useState("");
  const wasSharingLocation = useRef(false);
  const professionalLocationTimestamp = useRef(0);
  const routeStart = useRef<Coordinates | null>(null);
  const lastRouteRequest = useRef(0);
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
  const sharedProfessionalLocation = useQuery({
    queryKey: professionalLocationQueryKey,
    enabled: viewer === "professional" && mapOpen,
    gcTime: 0,
    queryFn: async (): Promise<BookingMapLocation | null> => {
      const { data, error } = await supabase
        .from("professional_live_locations")
        .select("latitude,longitude,updated_at")
        .eq("professional_id", professionalId)
        .maybeSingle();
      if (error) throw error;
      return data ? { latitude: data.latitude, longitude: data.longitude, updatedAt: data.updated_at } : null;
    },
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

  useEffect(() => {
    if (viewer !== "professional" || !mapOpen || !sharedProfessionalLocation.isSuccess) return;
    if (sharedProfessionalLocation.data) {
      wasSharingLocation.current = true;
      const updatedAt = Date.parse(sharedProfessionalLocation.data.updatedAt);
      if (Number.isFinite(updatedAt) && updatedAt > professionalLocationTimestamp.current) {
        setProfessionalLocation({
          latitude: sharedProfessionalLocation.data.latitude,
          longitude: sharedProfessionalLocation.data.longitude,
          accuracy_m: null,
        });
        professionalLocationTimestamp.current = updatedAt;
        setGpsMessage("");
      }
      return;
    }
    if (wasSharingLocation.current) {
      wasSharingLocation.current = false;
      setProfessionalLocation(null);
      professionalLocationTimestamp.current = 0;
      setRoute(null);
      routeStart.current = null;
      setRouteMessage("Location sharing ended; get a fresh GPS fix to continue.");
    }
  }, [mapOpen, professionalLocationTimestamp, sharedProfessionalLocation.data, sharedProfessionalLocation.isSuccess, viewer]);

  useEffect(() => {
    if (viewer !== "professional" || !mapOpen) return;
    const channel = supabase
      .channel(`professional-map-live-location-${professionalId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "professional_live_locations", filter: `professional_id=eq.${professionalId}` },
        () => { void queryClient.invalidateQueries({ queryKey: professionalLocationQueryKey }); },
      )
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [mapOpen, professionalId, professionalLocationQueryKey, queryClient, viewer]);

  useEffect(() => {
    if (!route || !routeStart.current || !professionalLocation) return;
    const from = routeStart.current;
    const latitudeDelta = (professionalLocation.latitude - from.latitude) * 111;
    const longitudeDelta = (professionalLocation.longitude - from.longitude) * 111 * Math.cos(from.latitude * Math.PI / 180);
    if (Math.hypot(latitudeDelta, longitudeDelta) > 0.15) {
      setRoute(null);
      routeStart.current = null;
      setRouteMessage("Your location changed. Request directions again for an updated route.");
    }
  }, [professionalLocation, route]);

  if (viewer === "customer") {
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

    if (!location.data) return null;

    const heading = "Professional’s shared live location";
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
        <LeafletMapCanvas professionalLocation={location.data} label={heading} />
      </div>
    );
  }

  const destination = location.data ?? null;
  const hasDestination = Boolean(destination || address.trim());

  const toggleMap = async () => {
    if (mapOpen) {
      setMapOpen(false);
      setProfessionalLocation(null);
      professionalLocationTimestamp.current = 0;
      setRoute(null);
      routeStart.current = null;
      wasSharingLocation.current = false;
      queryClient.removeQueries({ queryKey: professionalLocationQueryKey });
      setGpsMessage("");
      setRouteMessage("");
      return;
    }

    setMapOpen(true);
    setGpsLoading(true);
    setGpsMessage("");
    try {
      const coordinates = await requestCurrentLocation();
      setProfessionalLocation(coordinates);
      professionalLocationTimestamp.current = Date.now();
    } catch (error) {
      setGpsMessage(error instanceof Error ? error.message : "Your GPS location is unavailable. You can still use the service address.");
    } finally {
      setGpsLoading(false);
    }
  };

  const getDirections = async () => {
    if (!destination) {
      setRouteMessage("This booking has no saved GPS pin. Use Navigate to Customer with the service address instead.");
      return;
    }
    if (!professionalLocation) {
      setRouteMessage("Allow GPS access to calculate a route from your current location.");
      return;
    }
    if (Date.now() - lastRouteRequest.current < 1_000) return;

    lastRouteRequest.current = Date.now();
    setRouteLoading(true);
    setRouteMessage("");
    try {
      const result = await getDrivingRoute(professionalLocation, destination);
      routeStart.current = professionalLocation;
      setRoute(result);
    } catch (error) {
      setRoute(null);
      routeStart.current = null;
      setRouteMessage(error instanceof Error ? error.message : "A route could not be calculated. Try Google Maps navigation.");
    } finally {
      setRouteLoading(false);
    }
  };

  const openGoogleMaps = () => {
    if (!hasDestination) {
      setGpsMessage("This booking has no service address or GPS pin for navigation.");
      return;
    }
    if (professionalLocation) {
      window.open(googleMapsDirectionsUrl(professionalLocation, destination, address), "_blank", "noopener,noreferrer");
      return;
    }

    const fallbackUrl = googleMapsDirectionsUrl(null, destination, address);
    const navigationWindow = window.open(fallbackUrl, "_blank");
    if (navigationWindow) navigationWindow.opener = null;
    setGpsLoading(true);
    setGpsMessage("");
    void requestCurrentLocation().then((coordinates) => {
      setProfessionalLocation(coordinates);
      professionalLocationTimestamp.current = Date.now();
      const url = googleMapsDirectionsUrl(coordinates, destination, address);
      if (navigationWindow && !navigationWindow.closed) navigationWindow.location.replace(url);
      else if (!navigationWindow) window.location.assign(url);
    }).catch((error: unknown) => {
      setGpsMessage(error instanceof Error
        ? `${error.message} Google Maps opened with the service destination.`
        : "GPS is unavailable. Google Maps opened with the service destination.");
      if (!navigationWindow) window.location.assign(fallbackUrl);
    }).finally(() => setGpsLoading(false));
  };

  const distanceKm = route ? new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 }).format(route.distanceMeters / 1000) : "";

  return (
    <section className="space-y-3 border-t border-border pt-3">
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant={mapOpen ? "secondary" : "outline"} onClick={() => void toggleMap()} disabled={gpsLoading} aria-expanded={mapOpen} className="min-h-10">
          {gpsLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <MapPin className="h-4 w-4" />}
          {mapOpen ? "Hide Map" : gpsLoading ? "Getting GPS…" : "View Map"}
        </Button>
        <Button type="button" variant="outline" onClick={openGoogleMaps} disabled={!hasDestination || gpsLoading} className="min-h-10">
          <Navigation className="h-4 w-4" />Navigate to Customer
        </Button>
      </div>

      <p className="text-[11px] leading-relaxed text-muted-foreground">
        In-app directions send both GPS pins to the free route service. Google Maps receives the service destination and available GPS start only when opened.
      </p>
      {sharedProfessionalLocation.data && <p role="status" className="text-[11px] text-muted-foreground">Your existing location sharing is active; your marker updates while this map is open.</p>}
      {gpsMessage && <p role="status" className="text-xs text-muted-foreground">{gpsMessage}</p>}

      {mapOpen && (
        <div className="space-y-3">
          {location.isLoading && <p role="status" className="text-xs text-muted-foreground">Loading the saved service pin…</p>}
          {location.isError && <p role="alert" className="text-xs text-muted-foreground">The saved GPS pin couldn’t be loaded. The service address is still available above.</p>}
          {!destination && !location.isLoading && !location.isError && (
            <p className="border border-border bg-muted/40 px-3 py-3 text-xs text-muted-foreground">
              No GPS pin was saved for this address, so an in-app route can’t be shown. Use Navigate to Customer to open the entered address.
            </p>
          )}

          {(destination || professionalLocation) && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <p className="font-semibold text-foreground">Booking directions</p>
                {route && <p className="font-semibold text-primary">Driving distance · {distanceKm} km</p>}
              </div>
              <LeafletMapCanvas
                professionalLocation={professionalLocation}
                customerLocation={destination}
                route={route}
                label="Professional and customer booking locations"
              />
              <div className="flex flex-wrap items-center gap-2">
                <Button type="button" onClick={() => void getDirections()} disabled={routeLoading || !destination || !professionalLocation} className="min-h-10">
                  {routeLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Route className="h-4 w-4" />}
                  {routeLoading ? "Finding route…" : "Get Directions"}
                </Button>
                <span className="text-[11px] text-muted-foreground">Free OSRM route · distance only; no traffic-based arrival time.</span>
              </div>
            </>
          )}

          {!professionalLocation && !gpsLoading && !gpsMessage && <p className="text-xs text-muted-foreground">Allow location access to add your live position and calculate a route.</p>}
          {routeMessage && <p role="status" className="text-xs text-muted-foreground">{routeMessage}</p>}
        </div>
      )}
    </section>
  );
}

function LeafletMapCanvas({
  professionalLocation = null,
  customerLocation = null,
  route = null,
  label,
}: {
  professionalLocation?: MapPoint | null;
  customerLocation?: BookingMapLocation | null;
  route?: RoutePath | null;
  label: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMapInstance | null>(null);
  const professionalMarkerRef = useRef<CircleMarker | null>(null);
  const customerMarkerRef = useRef<CircleMarker | null>(null);
  const routeLineRef = useRef<Polyline | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  const fittedOnePoint = useRef(false);
  const fittedBothPoints = useRef(false);
  const currentLocations = useRef({ professionalLocation, customerLocation });

  useEffect(() => {
    currentLocations.current = { professionalLocation, customerLocation };
  }, [professionalLocation, customerLocation]);

  useEffect(() => {
    let disposed = false;
    let createdMap: LeafletMapInstance | null = null;

    const mountMap = async () => {
      try {
        const leaflet = await import("leaflet");
        const container = containerRef.current;
        if (disposed || !container) return;

        const initial = currentLocations.current.customerLocation ?? currentLocations.current.professionalLocation;
        if (!initial) return;
        const point: LatLngExpression = [initial.latitude, initial.longitude];
        const map = leaflet.map(container, { scrollWheelZoom: false }).setView(point, 15);
        leaflet.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
          maxZoom: 19,
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>',
        }).addTo(map);
        mapRef.current = map;
        createdMap = map;
        setLoadFailed(false);
        setMapReady(true);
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
      professionalMarkerRef.current = null;
      customerMarkerRef.current = null;
      routeLineRef.current = null;
      setMapReady(false);
      fittedOnePoint.current = false;
      fittedBothPoints.current = false;
    };
  }, [label]);

  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map) return;
    const leaflet = import("leaflet");
    void leaflet.then((module) => {
      if (mapRef.current !== map) return;
      const colors = getComputedStyle(document.documentElement);
      const primary = colors.getPropertyValue("--primary").trim() || "currentColor";
      const destinationColor = colors.getPropertyValue("--destructive").trim() || primary;

      const syncMarker = (
        currentMarker: CircleMarker | null,
        point: MapPoint | BookingMapLocation | null,
        color: string,
        tooltip: string,
      ) => {
        if (!point) {
          currentMarker?.remove();
          return null;
        }
        const latLng: LatLngExpression = [point.latitude, point.longitude];
        if (currentMarker) {
          currentMarker.setLatLng(latLng);
          return currentMarker;
        }
        return module.circleMarker(latLng, {
          radius: 9,
          color,
          fillColor: color,
          fillOpacity: 0.9,
          weight: 3,
        }).addTo(map).bindTooltip(tooltip, { direction: "top", offset: [0, -8] });
      };

      professionalMarkerRef.current = syncMarker(
        professionalMarkerRef.current,
        professionalLocation,
        primary,
        "Professional’s current location",
      );
      customerMarkerRef.current = syncMarker(
        customerMarkerRef.current,
        customerLocation,
        destinationColor,
        "Customer’s service location",
      );

      const points = [professionalLocation, customerLocation]
        .filter((point): point is Coordinates | BookingMapLocation => point !== null)
        .map((point) => [point.latitude, point.longitude] as LatLngExpression);
      if (points.length === 2 && !fittedBothPoints.current) {
        map.fitBounds(module.latLngBounds(points), { padding: [28, 28], maxZoom: 15 });
        fittedBothPoints.current = true;
      } else if (points.length === 1 && !fittedOnePoint.current) {
        map.setView(points[0] as LatLngExpression, 15);
        fittedOnePoint.current = true;
      }
    }).catch(() => setLoadFailed(true));
  }, [customerLocation, mapReady, professionalLocation]);

  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map) return;
    void import("leaflet").then((leaflet) => {
      if (mapRef.current !== map) return;
      routeLineRef.current?.remove();
      routeLineRef.current = null;
      if (!route) return;

      const primary = getComputedStyle(document.documentElement).getPropertyValue("--primary").trim() || "currentColor";
      const positions = route.geometry.map(([latitude, longitude]) => [latitude, longitude] as LatLngExpression);
      const line = leaflet.polyline(positions, { color: primary, weight: 5, opacity: 0.88 }).addTo(map);
      routeLineRef.current = line;
      map.fitBounds(line.getBounds(), { padding: [28, 28], maxZoom: 15 });
    }).catch(() => setLoadFailed(true));
  }, [mapReady, route]);

  return (
    <div className="booking-location-map relative h-64 w-full overflow-hidden rounded-md border border-border bg-muted sm:h-72" role="application" aria-label={label}>
      <div ref={containerRef} className="h-full w-full" />
      {loadFailed && <div role="alert" className="absolute inset-0 grid place-items-center bg-muted px-4 text-center text-xs text-muted-foreground">The map couldn’t be loaded. The service address is still available above.</div>}
    </div>
  );
}