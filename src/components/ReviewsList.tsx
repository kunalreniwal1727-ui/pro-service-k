import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { type Review, type Profile } from "@/lib/types";
import { Star, ShieldCheck } from "lucide-react";

export function useProReviews(professionalId: string | undefined) {
  return useQuery({
    queryKey: ["reviews", professionalId],
    enabled: !!professionalId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("reviews")
        .select("*")
        .eq("professional_id", professionalId!)
        .order("created_at", { ascending: false })
        .limit(50);
      if (error) throw error;
      const list = (data ?? []) as Review[];
      const ids = Array.from(new Set(list.map((r) => r.customer_id)));
      if (ids.length === 0) return list;
      const { data: profs } = await supabase.from("profiles").select("*").in("id", ids);
      const map = new Map<string, Profile>((profs ?? []).map((p) => [p.id, p as Profile]));
      return list.map((r) => ({ ...r, customer: map.get(r.customer_id) })) as Review[];
    },
  });
}

export function ReviewsList({ professionalId }: { professionalId: string }) {
  const { data: reviews = [], isLoading } = useProReviews(professionalId);

  if (isLoading) {
    return <div className="h-24 rounded-2xl bg-muted animate-pulse" />;
  }
  if (reviews.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-border bg-card p-8 text-center text-sm text-muted-foreground">
        No verified reviews yet.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {reviews.map((r) => (
        <ReviewCard key={r.id} review={r} />
      ))}
    </div>
  );
}

function ReviewCard({ review }: { review: Review }) {
  const name = review.customer?.name ?? "Customer";
  return (
    <div className="rounded-2xl border border-border bg-card/80 backdrop-blur p-4 shadow-soft">
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-2xl bg-gradient-primary text-primary-foreground grid place-items-center font-bold shrink-0">
          {name.charAt(0).toUpperCase()}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <p className="font-semibold text-sm">{name}</p>
            <span className="inline-flex items-center gap-1 text-[10px] uppercase font-bold tracking-wide text-primary bg-primary/10 px-2 py-0.5 rounded-full">
              <ShieldCheck className="w-3 h-3" /> Verified
            </span>
            <span className="text-[11px] text-muted-foreground">
              {new Date(review.created_at).toLocaleDateString()}
            </span>
          </div>
          <div className="flex items-center gap-0.5 mt-1">
            {[1, 2, 3, 4, 5].map((n) => (
              <Star
                key={n}
                className={`w-3.5 h-3.5 ${
                  n <= review.rating ? "fill-amber-500 text-amber-500" : "text-muted-foreground/30"
                }`}
              />
            ))}
          </div>
          {review.comment && (
            <p className="text-sm text-foreground/90 mt-2 leading-snug">{review.comment}</p>
          )}
          {review.tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mt-2">
              {review.tags.map((t) => (
                <span key={t} className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-secondary border border-border">
                  {t}
                </span>
              ))}
            </div>
          )}
          {review.photos.length > 0 && (
            <div className="grid grid-cols-4 gap-2 mt-3">
              {review.photos.map((p, i) => (
                <a key={i} href={p} target="_blank" rel="noreferrer" className="aspect-square rounded-lg overflow-hidden border border-border block">
                  <img src={p} alt="" loading="lazy" className="w-full h-full object-cover hover:scale-105 transition-transform" />
                </a>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
