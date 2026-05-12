// Shared Supabase query helpers + react-query keys.
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Professional, Booking, Notification } from "./types";

export function useProfessionalsQuery() {
  return useQuery({
    queryKey: ["professionals"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("professionals")
        .select("*")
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
      const { data, error } = await supabase
        .from("bookings")
        .select("*, professional:professionals(*)")
        .eq("customer_id", userId!)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Booking[];
    },
  });
}

export function useProBookingsQuery(professionalId: string | undefined) {
  return useQuery({
    queryKey: ["bookings", "pro", professionalId],
    enabled: !!professionalId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("bookings")
        .select("*, professional:professionals(*), customer:profiles!bookings_customer_id_fkey(*)")
        .eq("professional_id", professionalId!)
        .order("created_at", { ascending: false });
      if (error) {
        // Fallback if FK alias not set up
        const { data: d2, error: e2 } = await supabase
          .from("bookings")
          .select("*, professional:professionals(*)")
          .eq("professional_id", professionalId!)
          .order("created_at", { ascending: false });
        if (e2) throw e2;
        return (d2 ?? []) as Booking[];
      }
      return (data ?? []) as Booking[];
    },
  });
}

export function useMyProRecord(userId: string | undefined) {
  return useQuery({
    queryKey: ["my-pro-record", userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("professionals")
        .select("id, verification_status, name")
        .eq("user_id", userId!)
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
