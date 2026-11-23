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
        .select("*")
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
        .select("*, professional:professionals(*)")
        .eq("customer_id", userId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return attachBookingProtection((data ?? []) as Booking[]);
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
        .select("*, professional:professionals(*)")
        .eq("professional_id", professionalId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      const list = (data ?? []) as Booking[];
      if (list.length === 0) return list;
      const { data: profs, error: contactError } = await supabase.rpc("get_booking_customer_contacts", {
        _professional_id: professionalId,
      });
      if (contactError) throw contactError;
      const map = new Map((profs ?? []).map((p) => [p.id, p]));
      return attachBookingProtection(list.map((b) => ({ ...b, customer: map.get(b.customer_id) ?? undefined })) as Booking[]);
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
        .select("id, verification_status, name")
        .eq("user_id", userId)
        .maybeSingle();
      if (error) throw error;
      return data as { id: string; verification_status: string; name: string } | null;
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
