// Shared Supabase query helpers + react-query keys.
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Professional, Booking, Notification } from "./types";

async function attachBookingProtection(bookings: Booking[]) {
  if (bookings.length === 0) return bookings;
  const { data, error } = await supabase.rpc("get_my_booking_protection", {
    _booking_ids: bookings.map((booking) => booking.id),
  });
  if (error) throw error;
  const states = new Map((data ?? []).map((item) => [item.booking_id, item]));
  return bookings.map((booking) => {
    const state = states.get(booking.id);
    return {
      ...booking,
      protection_eligible: state?.eligible ?? false,
      protection_window_ends_at: state?.window_ends_at ?? null,
    };
  });
}

export function useProfessionalsQuery() {
  return useQuery({
    queryKey: ["professionals"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("professionals")
        .select("id,user_id,name,category,city,experience,rate,bio,skills,rating,reviews_count,available,photo_url,created_at,updated_at,verification_status,working_radius_km,is_online,quick_service_enabled")
        .order("reviews_count", { ascending: false })
        .order("rating", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Professional[];
    },
  });
}

export function useMyBookingsQuery(userId: string | undefined) {
  return useQuery({
    queryKey: ["bookings", "customer", userId],
    enabled: !!userId,
    queryFn: async () => {
      if (!userId) return [];
      const { data, error } = await supabase
        .from("bookings")
        .select("*, professional:professionals(id,user_id,name,category,city,experience,rate,bio,skills,rating,reviews_count,available,photo_url,verification_status,working_radius_km)")
        .eq("customer_id", userId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      const bookings = (data ?? []) as Booking[];
      return attachBookingProtection(bookings);
    },
  });
}

export function useProBookingsQuery(professionalId: string | undefined) {
  return useQuery({
    queryKey: ["bookings", "pro", professionalId],
    enabled: !!professionalId,
    queryFn: async () => {
      if (!professionalId) return [];
      const { data, error } = await supabase
        .from("bookings")
        .select("*, professional:professionals(id,user_id,name,category,city,experience,rate,bio,skills,rating,reviews_count,available,photo_url,verification_status,working_radius_km)")
        .eq("professional_id", professionalId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      const list = (data ?? []) as Booking[];
      if (list.length === 0) return list;
      const { data: contexts, error: contactError } = await supabase.rpc("get_my_professional_booking_context_v2", {
        _booking_ids: list.map((booking) => booking.id),
      });
      if (contactError) throw contactError;
      const contextByBooking = new Map((contexts ?? []).map((context) => [context.booking_id, context]));
      return attachBookingProtection(list.map((booking) => {
        const context = contextByBooking.get(booking.id);
        return {
          ...booking,
          is_repeat_booking: context?.is_repeat_booking ?? false,
          customer: context ? {
            id: context.customer_id,
            name: context.customer_name,
            avatar_url: context.customer_avatar_url,
          } : undefined,
        } as Booking;
      }));
    },
  });
}

export function useMyProRecord(userId: string | undefined) {
  return useQuery({
    queryKey: ["my-pro-record", userId],
    enabled: !!userId,
    queryFn: async () => {
      if (!userId) return null;
      const { data, error } = await supabase
        .from("professionals")
        .select("id, verification_status, name, available")
        .eq("user_id", userId)
        .maybeSingle();
      if (error) throw error;
      if (!data) return null;
      const { data: presence, error: presenceError } = await supabase.rpc("get_my_professional_presence");
      if (presenceError) throw presenceError;
      const presenceData = presence && typeof presence === "object" && !Array.isArray(presence)
        ? presence as Record<string, unknown>
        : {};
      return {
        ...data,
        is_online: presenceData["is_online"] === true,
        online_until: typeof presenceData["online_until"] === "string" ? presenceData["online_until"] : null,
        quick_service_enabled: presenceData["quick_service_enabled"] === true,
        location_sharing_enabled: presenceData["location_sharing_enabled"] === true,
      };
    },
  });
}

export function useNotificationsQuery(userId: string | undefined) {
  return useQuery({
    queryKey: ["notifications", userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("notifications")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(20);
      if (error) throw error;
      return (data ?? []) as Notification[];
    },
  });
}
