import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Search, SlidersHorizontal } from "lucide-react";
import { Input } from "@/components/ui/input";
import { CATEGORIES, type ProfessionalSummary } from "@/lib/types";
import { ProCard, ProCardSkeleton, EmptyPros } from "@/components/ProCard";
import { BookingModal } from "@/components/BookingModal";
import { ProDetailModal } from "@/components/ProDetailModal";
import { AuthModal } from "@/components/AuthModal";
import { Button } from "@/components/ui/button";
import { useProfessionalsQuery } from "@/lib/queries";
import { useAuth } from "@/lib/auth";
import { toast } from "sonner";
import { useFavoriteIds, useToggleFavorite } from "@/lib/favorites";

type ServicesSearch = { q?: string; cat?: string; city?: string };

export const Route = createFileRoute("/services")({
  component: Services,
  head: () => ({
    meta: [
      { title: "Find Home Services Near You | ProService" },
      { name: "description", content: "Browse available home-service professionals, compare profiles, and find the right service for your needs." },
      { property: "og:title", content: "Find Home Services Near You | ProService" },
      { property: "og:description", content: "Browse available home-service professionals, compare profiles, and find the right service for your needs." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  validateSearch: (s: Record<string, unknown>): ServicesSearch => ({
    q: typeof s.q === "string" ? s.q : undefined,
    cat: typeof s.cat === "string" ? s.cat : undefined,
    city: typeof s.city === "string" ? s.city : undefined,
  }),
});

function Services() {
  const search = Route.useSearch();
  const { user } = useAuth();
  const { data: pros = [], isLoading, isError: professionalsError, refetch: refetchProfessionals } = useProfessionalsQuery();
  const favoriteIds = useFavoriteIds(user?.id);
  const favoriteMutation = useToggleFavorite(user?.id);
  const [booking, setBooking] = useState<ProfessionalSummary | null>(null);
  const [detail, setDetail] = useState<ProfessionalSummary | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [pendingPro, setPendingPro] = useState<ProfessionalSummary | null>(null);
  const [pendingFavoriteId, setPendingFavoriteId] = useState<string | null>(null);
  const [favoriteToSave, setFavoriteToSave] = useState<string | null>(null);

  const requestBook = (p: ProfessionalSummary) => {
    if (!user) {
      setPendingPro(p);
      setAuthOpen(true);
      toast.message("Sign in to continue booking", { description: `Booking ${p.name} — login to confirm your slot.` });
      return;
    }
    setBooking(p);
  };

  const requestFav = (id: string) => {
    if (!user) {
      setPendingFavoriteId(id);
      setAuthOpen(true);
      toast.message("Sign in to save favorites");
      return;
    }
    if (favoriteIds.isError) {
      toast.error("Could not load saved professionals. Please try again.");
      return;
    }
    if (favoriteIds.isLoading) return;
    favoriteMutation.mutate({ professionalId: id, shouldFavorite: !favoriteIds.data?.includes(id) });
  };

  const [q, setQ] = useState(search.q ?? "");
  const [cat, setCat] = useState<string | undefined>(search.cat);
  const [city, setCity] = useState(search.city ?? "");
  const [available, setAvailable] = useState(false);
  const [sort, setSort] = useState<"rating" | "price-low" | "price-high">("rating");

  useEffect(() => {
    if (!user?.id || !favoriteToSave) return;
    favoriteMutation.mutate({ professionalId: favoriteToSave, shouldFavorite: true });
    setFavoriteToSave(null);
  }, [favoriteMutation.mutate, favoriteToSave, user?.id]);

  const filtered = useMemo(() => {
    let list = [...pros];
    if (cat) list = list.filter((p) => p.category === cat);
    if (q) {
      const t = q.toLowerCase();
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(t) ||
          p.city.toLowerCase().includes(t) ||
          p.bio.toLowerCase().includes(t) ||
          p.skills.some((s: string) => s.toLowerCase().includes(t)) ||
          p.category.toLowerCase().includes(t),
      );
    }
    if (city) list = list.filter((p) => p.city.toLowerCase().includes(city.toLowerCase()));
    if (available) list = list.filter((p) => p.available);
    if (sort === "rating") list.sort((a, b) => b.rating - a.rating);
    if (sort === "price-low") list.sort((a, b) => a.rate - b.rate);
    if (sort === "price-high") list.sort((a, b) => b.rate - a.rate);
    return list;
  }, [pros, q, cat, city, available, sort]);

  return (
    <>
      <section className="page-container pb-12">
        <div className="page-heading"><p className="mb-2 text-xs font-bold text-primary">HOME SERVICES</p><h1>Find your next helping hand.</h1><p>{professionalsError ? "Professionals couldn’t be loaded." : isLoading ? "Loading professionals…" : `${filtered.length} professional${filtered.length !== 1 ? "s" : ""} found`}</p><p className="text-xs">Verified professionals · Service history · Support for platform bookings</p></div>
        <div className="grid gap-7 lg:grid-cols-[220px_minmax(0,1fr)]">
          <aside className="min-w-0 lg:border-r lg:border-border lg:pr-6">
            <div className="mb-4 flex items-center justify-between"><h2 className="flex items-center gap-2 text-sm font-bold"><SlidersHorizontal className="h-4 w-4 text-primary" />Filters</h2><Button variant="link" className="h-auto p-0 text-xs" onClick={() => { setQ(""); setCat(undefined); setCity(""); setAvailable(false); setSort("rating"); }}>Reset</Button></div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
              <label className="text-xs font-semibold">Search<div className="relative mt-2"><Search className="absolute left-3 top-3.5 h-4 w-4 text-muted-foreground" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Service or skill" className="h-11 pl-9" /></div></label>
              <label className="text-xs font-semibold">City<Input value={city} onChange={(e) => setCity(e.target.value)} placeholder="Any city" className="mt-2 h-11" /></label>
              <label className="text-xs font-semibold">Sort by<select aria-label="Sort professionals" value={sort} onChange={(e) => { const value = e.target.value; if (value === "rating" || value === "price-low" || value === "price-high") setSort(value); }} className="mt-2 h-11 w-full rounded-lg border border-input bg-surface px-3 text-sm"><option value="rating">Top rated</option><option value="price-low">Price: low to high</option><option value="price-high">Price: high to low</option></select></label>
              <label className="flex items-center gap-2 text-xs font-medium"><input type="checkbox" checked={available} onChange={(e) => setAvailable(e.target.checked)} className="accent-primary" />Available now</label>
            </div>
            <div className="mt-6 border-t border-border pt-4"><h3 className="mb-3 text-xs font-bold">Categories</h3><div className="grid grid-cols-2 gap-1 sm:grid-cols-3 lg:grid-cols-1"><Button variant="ghost" onClick={() => setCat(undefined)} className={`justify-start text-xs ${!cat ? "bg-sage text-primary" : "text-muted-foreground"}`}>All services</Button>{CATEGORIES.map((c) => <Button key={c.id} variant="ghost" onClick={() => setCat(c.id)} className={`justify-start text-xs ${cat === c.id ? "bg-sage text-primary" : "text-muted-foreground"}`}>{c.name}</Button>)}</div></div>
          </aside>
          <div className="min-w-0">
        <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {professionalsError ? (
            <div className="col-span-full flex flex-wrap items-center justify-between gap-3 border-y border-border py-6">
              <p className="text-sm text-muted-foreground">Try loading the professional list again.</p>
              <Button variant="outline" onClick={() => { void refetchProfessionals(); }}>Try again</Button>
            </div>
          ) : isLoading ? (
            Array.from({ length: 6 }).map((_, i) => <ProCardSkeleton key={i} />)
          ) : filtered.length === 0 ? (
            <EmptyPros />
          ) : (
            filtered.map((p) => (
              <ProCard
                key={p.id}
                pro={p}
                isFav={favoriteIds.data?.includes(p.id) ?? false}
                isFavBusy={Boolean(user && (favoriteIds.isLoading || favoriteMutation.isPending))}
                onToggleFav={() => requestFav(p.id)}
                onBook={() => requestBook(p)}
                onView={() => setDetail(p)}
              />
            ))
          )}
        </div>
          </div>
        </div>
      </section>

      <BookingModal
        pro={booking}
        open={!!booking}
        onOpenChange={(v) => !v && setBooking(null)}
        onLogin={() => { if (booking) setPendingPro(booking); setAuthOpen(true); }}
      />
      <ProDetailModal pro={detail} open={!!detail} onOpenChange={(v) => !v && setDetail(null)} onBook={requestBook} isFavorite={Boolean(detail && favoriteIds.data?.includes(detail.id))} favoriteBusy={Boolean(user && (favoriteIds.isLoading || favoriteMutation.isPending))} onToggleFavorite={() => detail && requestFav(detail.id)} />
      <AuthModal
        open={authOpen}
        onOpenChange={(v) => { setAuthOpen(v); if (!v) { setPendingPro(null); setPendingFavoriteId(null); } }}
        onSuccess={() => {
          if (pendingPro) { setBooking(pendingPro); setPendingPro(null); }
          if (pendingFavoriteId) setFavoriteToSave(pendingFavoriteId);
        }}
      />
    </>
  );
}
