import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { ProfessionalSummary, SavedLocation } from "@/lib/types";

export type Coordinates = {
  latitude: number;
  longitude: number;
  accuracy_m: number | null;
};

export function requestCurrentLocation(): Promise<Coordinates> {
  if (typeof navigator === "undefined" || !navigator.geolocation) {
    return Promise.reject(new Error("Location access isn’t available here. Enter your city or address instead."));
  }

  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      (position) => resolve({
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        accuracy_m: Number.isFinite(position.coords.accuracy) ? position.coords.accuracy : null,
      }),
      (error) => {
        const message = error.code === error.PERMISSION_DENIED
          ? "Location permission was declined. You can still enter your city or address manually."
          : error.code === error.TIMEOUT
            ? "Couldn’t get your location in time. Try again or enter your address manually."
            : "Couldn’t get your location. You can still enter your city or address manually.";
        reject(new Error(message));
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 15000 },
    );
  });
}

export function useSavedLocations(userId: string | undefined) {
  return useQuery({
    queryKey: ["saved-locations", userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      if (!userId) return [];
      const { data, error } = await supabase
        .from("customer_saved_locations")
        .select("id,label,address,city,latitude,longitude,accuracy_m,is_default,created_at")
        .eq("user_id", userId)
        .order("is_default", { ascending: false })
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as SavedLocation[];
    },
  });
}

export function useNearbyProfessionals(
  coordinates: Coordinates | null,
  category: string | null,
  quickOnly: boolean,
) {
  return useQuery({
    queryKey: ["nearby-professionals", coordinates?.latitude, coordinates?.longitude, category, quickOnly],
    enabled: coordinates !== null,
    queryFn: async () => {
      if (!coordinates) return [];
      const { data, error } = await supabase.rpc("get_nearby_professionals", {
        _latitude: coordinates.latitude,
        _longitude: coordinates.longitude,
        _category: category ?? undefined,
        _quick_only: quickOnly,
      });
      if (error) throw error;
      return (data ?? []).map(({ professional_id, ...professional }) => ({
        ...professional,
        id: professional_id,
      })) satisfies ProfessionalSummary[];
    },
  });
}