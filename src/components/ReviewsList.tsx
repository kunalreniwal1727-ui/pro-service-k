import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { type Review, type Profile } from "@/lib/types";
import { Star, ShieldCheck, Camera, X, ArrowUpDown, Award } from "lucide-react";

type SortKey = "recent" | "highest" | "lowest" | "photos";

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
        .limit(100);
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

function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${d}d ago`;
  const mo = Math.floor(d / 30);
  if (mo < 12) return `${mo}mo ago`;
  return `${Math.floor(mo / 12)}y ago`;
}

export function RatingBreakdown({ reviews }: { reviews: Review[] }) {
  const total = reviews.length;
  const avg = total ? reviews.reduce((s, r) => s + r.rating, 0) / total : 0;
  const buckets = [5, 4, 3, 2, 1].map((n) => ({
    n,
    count: reviews.filter((r) => Math.round(r.rating) === n).length,
  }));
  const topRated = total >= 5 && avg >= 4.5;

  return (
    <div className="rounded-3xl border border-border bg-gradient-to-br from-card to-secondary/40 p-5 shadow-soft">
      <div className="flex flex-wrap items-end gap-6">
        <div>
          <div className="flex items-baseline gap-2">
            <span className="text-4xl font-bold tracking-tight">
              {total ? avg.toFixed(1) : "—"}
            </span>
            <span className="text-sm text-muted-foreground">/ 5</span>
          </div>
          <div className="flex items-center gap-0.5 mt-1">
            {[1, 2, 3, 4, 5].map((n) => (
              <Star
                key={n}
                className={`w-4 h-4 ${
                  n <= Math.round(avg) ? "fill-amber-500 text-amber-500" : "text-muted-foreground/30"
                }`}
              />
            ))}
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            {total} verified review{total === 1 ? "" : "s"}
          </p>
          {topRated && (
            <span className="mt-2 inline-flex items-center gap-1 text-[10px] uppercase font-bold tracking-wide text-amber-700 bg-amber-100 border border-amber-200 px-2 py-0.5 rounded-full">
              <Award className="w-3 h-3" /> Top Rated Professional
            </span>
          )}
        </div>
        <div className="flex-1 min-w-[180px] space-y-1.5">
          {buckets.map((b) => {
            const pct = total ? (b.count / total) * 100 : 0;
            return (
              <div key={b.n} className="flex items-center gap-2 text-xs">
                <span className="w-6 text-muted-foreground tabular-nums">{b.n}★</span>
                <div className="flex-1 h-2 rounded-full bg-muted overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-amber-400 to-amber-500 transition-all"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <span className="w-6 text-right text-muted-foreground tabular-nums">{b.count}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function ReviewsList({
  professionalId,
  showBreakdown = true,
}: {
  professionalId: string;
  showBreakdown?: boolean;
}) {
  const { data: reviews = [], isLoading } = useProReviews(professionalId);
  const [sort, setSort] = useState<SortKey>("recent");
  const [lightbox, setLightbox] = useState<string | null>(null);

  const sorted = useMemo(() => {
    let list = [...reviews];
    if (sort === "photos") list = list.filter((r) => r.photos.length > 0);
    if (sort === "highest") list.sort((a, b) => b.rating - a.rating);
    else if (sort === "lowest") list.sort((a, b) => a.rating - b.rating);
    else list.sort((a, b) => +new Date(b.created_at) - +new Date(a.created_at));
    return list;
  }, [reviews, sort]);

  if (isLoading) {
    return <div className="h-32 rounded-3xl bg-muted animate-pulse" />;
  }

  return (
    <div className="space-y-4">
      {showBreakdown && <RatingBreakdown reviews={reviews} />}

      {reviews.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-border bg-card/60 p-10 text-center text-sm text-muted-foreground">
          No verified reviews yet. Be the first to book and review.
        </div>
      ) : (
        <>
          <div className="flex items-center gap-2 flex-wrap">
            <ArrowUpDown className="w-3.5 h-3.5 text-muted-foreground" />
            {([
              ["recent", "Most recent"],
              ["highest", "Highest"],
              ["lowest", "Lowest"],
              ["photos", "With photos"],
            ] as [SortKey, string][]).map(([k, label]) => (
              <button
                key={k}
                onClick={() => setSort(k)}
                className={`text-xs font-semibold px-3 py-1.5 rounded-full border transition ${
                  sort === k
                    ? "bg-foreground text-background border-foreground"
                    : "bg-card border-border hover:border-foreground/40"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="space-y-3">
            {sorted.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border bg-card/60 p-6 text-center text-xs text-muted-foreground">
                No reviews match this filter.
              </div>
            ) : (
              sorted.map((r) => (
                <ReviewCard key={r.id} review={r} onOpenPhoto={setLightbox} />
              ))
            )}
          </div>
        </>
      )}

      {lightbox && (
        <div
          onClick={() => setLightbox(null)}
          className="fixed inset-0 z-[100] bg-black/85 backdrop-blur-sm grid place-items-center p-6 animate-in fade-in"
        >
          <button
            className="absolute top-5 right-5 w-10 h-10 grid place-items-center rounded-full bg-white/10 text-white hover:bg-white/20"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
          <img src={lightbox} alt="" className="max-h-[85vh] max-w-full rounded-2xl shadow-2xl" />
        </div>
      )}
    </div>
  );
}

function ReviewCard({
  review,
  onOpenPhoto,
}: {
  review: Review;
  onOpenPhoto: (url: string) => void;
}) {
  const name = review.customer?.name ?? "Customer";
  const avatar = review.customer?.avatar_url;
  return (
    <div className="group rounded-3xl border border-border bg-card/70 backdrop-blur-xl p-5 shadow-soft hover:shadow-float hover:-translate-y-0.5 transition-all duration-300">
      <div className="flex items-start gap-3.5">
        {avatar ? (
          <img
            src={avatar}
            alt={name}
            className="w-11 h-11 rounded-2xl object-cover shrink-0 ring-2 ring-background shadow-soft"
          />
        ) : (
          <div className="w-11 h-11 rounded-2xl bg-gradient-primary text-primary-foreground grid place-items-center font-bold shrink-0 shadow-soft">
            {name.charAt(0).toUpperCase()}
          </div>
        )}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <p className="font-semibold text-sm">{name}</p>
            <span className="inline-flex items-center gap-1 text-[10px] uppercase font-bold tracking-wide text-success bg-success/10 px-2 py-0.5 rounded-full">
              <ShieldCheck className="w-3 h-3" /> Verified service
            </span>
          </div>
          <div className="flex items-center gap-2 mt-1">
            <div className="flex items-center gap-0.5">
              {[1, 2, 3, 4, 5].map((n) => (
                <Star
                  key={n}
                  className={`w-3.5 h-3.5 ${
                    n <= review.rating ? "fill-amber-500 text-amber-500" : "text-muted-foreground/30"
                  }`}
                />
              ))}
            </div>
            <span className="text-[11px] text-muted-foreground">· {timeAgo(review.created_at)}</span>
          </div>
          {review.comment && (
            <p className="text-sm text-foreground/90 mt-2.5 leading-relaxed">
              "{review.comment}"
            </p>
          )}
          {review.tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mt-3">
              {review.tags.map((t) => (
                <span
                  key={t}
                  className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-secondary border border-border"
                >
                  {t}
                </span>
              ))}
            </div>
          )}
          {review.photos.length > 0 && (
            <div className="mt-3">
              <div className="flex items-center gap-1 text-[10px] uppercase font-bold tracking-wide text-muted-foreground mb-1.5">
                <Camera className="w-3 h-3" /> {review.photos.length} photo
                {review.photos.length === 1 ? "" : "s"}
              </div>
              <div className="grid grid-cols-4 gap-2">
                {review.photos.map((p, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => onOpenPhoto(p)}
                    className="aspect-square rounded-xl overflow-hidden border border-border block group/img"
                  >
                    <img
                      src={p}
                      alt=""
                      loading="lazy"
                      className="w-full h-full object-cover group-hover/img:scale-110 transition-transform duration-300"
                    />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
