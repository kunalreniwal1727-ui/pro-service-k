import { useQuery } from "@tanstack/react-query";
import { Heart, Repeat2, UsersRound } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

type RetentionStats = {
  favoriteCount: number;
  repeatCustomerCount: number;
  completedRepeatBookings: number;
};

function toCount(value: unknown) {
  const count = Number(value);
  return Number.isFinite(count) && count >= 0 ? count : 0;
}

export function ProfessionalRetentionStats({ professionalId }: { professionalId: string }) {
  const { data, isLoading, isError } = useQuery({
    queryKey: ["professional-retention", professionalId],
    enabled: Boolean(professionalId),
    queryFn: async (): Promise<RetentionStats> => {
      const { data: result, error } = await supabase.rpc("get_professional_retention_stats", { _professional_id: professionalId });
      if (error) throw error;
      if (!result || typeof result !== "object" || Array.isArray(result)) {
        return { favoriteCount: 0, repeatCustomerCount: 0, completedRepeatBookings: 0 };
      }
      return {
        favoriteCount: toCount(result["favorite_count"]),
        repeatCustomerCount: toCount(result["repeat_customer_count"]),
        completedRepeatBookings: toCount(result["completed_repeat_bookings"]),
      };
    },
  });

  const items = [
    { label: "Customers who saved you", value: data?.favoriteCount ?? 0, Icon: Heart },
    { label: "Repeat customers", value: data?.repeatCustomerCount ?? 0, Icon: UsersRound },
    { label: "Completed repeat services", value: data?.completedRepeatBookings ?? 0, Icon: Repeat2 },
  ];

  return (
    <section className="border-y border-border py-5">
      <div className="mb-4">
        <h2 className="font-bold">Customer retention</h2>
        <p className="mt-1 text-xs text-muted-foreground">Counts from actual Favorites and completed services.</p>
      </div>
      {isError ? (
        <p className="text-sm text-muted-foreground">Retention statistics are temporarily unavailable.</p>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {items.map(({ label, value, Icon }) => (
            <div key={label} className="min-w-0 border-b border-border py-3 sm:border-b-0 sm:border-r sm:last:border-r-0 sm:px-3 sm:first:pl-0">
              <div className="flex items-center gap-2 text-primary"><Icon className="h-4 w-4" /><span className="text-xs font-semibold">{label}</span></div>
              <p className="mt-2 text-2xl font-extrabold">{isLoading ? "—" : value.toLocaleString()}</p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}