import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Database } from "@/integrations/supabase/types";
import { supabase } from "@/integrations/supabase/client";
import type { ProfessionalSummary, RebookingDefaults } from "@/lib/types";
import { toast } from "sonner";

type FavoriteRow = Database["public"]["Functions"]["get_my_favorite_professionals"]["Returns"][number];
type RepeatRow = Database["public"]["Functions"]["get_my_repeat_professionals"]["Returns"][number];

export type FavoriteProfessional = ProfessionalSummary & {
  verification_status: string;
  account_suspended: boolean;
  favorited_at: string;
};

export type RepeatProfessional = ProfessionalSummary & {
  verification_status: string;
  account_suspended: boolean;
  lastBooking: RebookingDefaults;
};

export function useFavoriteIds(userId: string | undefined) {
  return useQuery({
    queryKey: ["favorite-ids", userId],
    enabled: Boolean(userId),
    staleTime: 0,
    queryFn: async () => {
      if (!userId) return [];
      const { data, error } = await supabase
        .from("favorites")
        .select("professional_id")
        .eq("customer_id", userId);
      if (error) throw error;
      return (data ?? []).map((favorite) => favorite.professional_id);
    },
  });
}

export function useMyFavoriteProfessionals(userId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: ["favorite-professionals", userId],
    enabled: Boolean(userId) && enabled,
    staleTime: 0,
    queryFn: async (): Promise<FavoriteProfessional[]> => {
      if (!userId) return [];
      const { data, error } = await supabase.rpc("get_my_favorite_professionals");
      if (error) throw error;
      return ((data ?? []) as FavoriteRow[]).map((row) => ({
        id: row.professional_id,
        name: row.name,
        category: row.category,
        city: row.city,
        experience: row.experience,
        rate: Number(row.rate),
        bio: row.bio,
        skills: row.skills,
        rating: Number(row.rating),
        reviews_count: row.reviews_count,
        available: row.available,
        photo_url: row.photo_url,
        verification_status: row.verification_status,
        account_suspended: row.account_suspended,
        favorited_at: row.favorited_at,
      }));
    },
  });
}

export function useMyRepeatProfessionals(userId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: ["repeat-professionals", userId],
    enabled: Boolean(userId) && enabled,
    staleTime: 0,
    queryFn: async (): Promise<RepeatProfessional[]> => {
      if (!userId) return [];
      const { data, error } = await supabase.rpc("get_my_repeat_professionals");
      if (error) throw error;
      return ((data ?? []) as RepeatRow[]).map((row) => ({
        id: row.professional_id,
        name: row.name,
        category: row.category,
        city: row.city,
        experience: row.experience,
        rate: Number(row.rate),
        bio: row.bio,
        skills: row.skills,
        rating: Number(row.rating),
        reviews_count: row.reviews_count,
        available: row.available,
        photo_url: row.photo_url,
        verification_status: row.verification_status,
        account_suspended: row.account_suspended,
        lastBooking: {
          bookingId: row.last_booking_id,
          date: row.last_booking_date,
          time: row.last_booking_time,
          address: row.last_booking_address,
          notes: row.last_booking_notes,
          packageId: row.last_package_id,
          durationMinutes: row.last_duration_minutes,
        },
      }));
    },
  });
}

export function useToggleFavorite(userId: string | undefined) {
  const queryClient = useQueryClient();
  const favoriteIdsKey = ["favorite-ids", userId] as const;

  return useMutation({
    mutationFn: async ({ professionalId, shouldFavorite }: { professionalId: string; shouldFavorite: boolean }) => {
      if (!userId) throw new Error("Sign in to manage Favorites");
      if (shouldFavorite) {
        const { error } = await supabase.from("favorites").insert({ customer_id: userId, professional_id: professionalId });
        if (error && error.code !== "23505") throw error;
      } else {
        const { error } = await supabase.from("favorites").delete().eq("customer_id", userId).eq("professional_id", professionalId);
        if (error) throw error;
      }
    },
    onMutate: async ({ professionalId, shouldFavorite }) => {
      await queryClient.cancelQueries({ queryKey: favoriteIdsKey });
      const previous = queryClient.getQueryData<string[]>(favoriteIdsKey) ?? [];
      const next = shouldFavorite
        ? previous.includes(professionalId) ? previous : [...previous, professionalId]
        : previous.filter((id) => id !== professionalId);
      queryClient.setQueryData(favoriteIdsKey, next);
      return { previous };
    },
    onError: (error, _variables, context) => {
      if (context) queryClient.setQueryData(favoriteIdsKey, context.previous);
      toast.error(error instanceof Error ? error.message : "Could not update Favorites");
    },
    onSuccess: (_data, variables) => {
      toast.success(variables.shouldFavorite ? "Added to Favorites" : "Removed from Favorites");
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: favoriteIdsKey });
      queryClient.invalidateQueries({ queryKey: ["favorite-professionals", userId] });
    },
  });
}