import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Search, SlidersHorizontal } from "lucide-react";
import { Input } from "@/components/ui/input";
import { CATEGORIES, type Professional } from "@/lib/types";
import { ProCard, ProCardSkeleton, EmptyPros } from "@/components/ProCard";
import { BookingModal } from "@/components/BookingModal";
import { ProDetailModal } from "@/components/ProDetailModal";
import { AuthModal } from "@/components/AuthModal";
import { Footer } from "@/components/Footer";
import { useProfessionalsQuery } from "@/lib/queries";
import { useAuth } from "@/lib/auth";
import { toast } from "sonner";

type ServicesSearch = { q?: string; cat?: string };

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
  }),
});

function Services() {
  const search = Route.useSearch();
  const { user } = useAuth();
  const { data: pros = [], isLoading } = useProfessionalsQuery();
  const [favs, setFavs] = useState<string[]>([]);
  const [booking, setBooking] = useState<Professional | null>(null);
  const [detail, setDetail] = useState<Professional | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [pendingPro, setPendingPro] = useState<Professional | null>(null);

  const requestBook = (p: Professional) => {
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
      setAuthOpen(true);
      toast.message("Sign in to save favorites");
      return;
    }
    setFavs((f) => (f.includes(id) ? f.filter((x) => x !== id) : [...f, id]));
  };

  const [q, setQ] = useState(search.q ?? "");
  const [cat, setCat] = useState<string | undefined>(search.cat);
  const [available, setAvailable] = useState(false);
  const [sort, setSort] = useState<"rating" | "price-low" | "price-high">("rating");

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
    if (available) list = list.filter((p) => p.available);
    if (sort === "rating") list.sort((a, b) => b.rating - a.rating);
    if (sort === "price-low") list.sort((a, b) => a.rate - b.rate);
    if (sort === "price-high") list.sort((a, b) => b.rate - a.rate);
    return list;
  }, [pros, q, cat, available, sort]);

  return (
    <>
      <section className="max-w-6xl mx-auto px-6">
        <div className="flex items-end justify-between gap-4 flex-wrap">
          <div>
            <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight">Find a pro</h1>
            <p className="text-muted-foreground text-sm mt-1">
              {isLoading ? "Loading…" : `${filtered.length} professional${filtered.length !== 1 ? "s" : ""} ready to help`}
            </p>
          </div>
        </div>

        <div className="sticky top-20 z-30 mt-6 -mx-6 px-6 py-3 backdrop-blur bg-background/85 border-b border-border">
          <div className="flex items-center gap-2 mb-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search services, skills, city…" className="rounded-xl h-11 pl-9" />
            </div>
            <div className="hidden sm:flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-muted-foreground" />
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as typeof sort)}
                className="h-11 rounded-xl border border-input bg-background px-3 text-sm font-medium"
              >
                <option value="rating">Top rated</option>
                <option value="price-low">Price: low → high</option>
                <option value="price-high">Price: high → low</option>
              </select>
              <label className="flex items-center gap-2 text-sm font-medium px-3 h-11 rounded-xl border border-input">
                <input type="checkbox" checked={available} onChange={(e) => setAvailable(e.target.checked)} className="accent-primary" />
                Available now
              </label>
            </div>
          </div>

          <div className="flex gap-2 overflow-x-auto scrollbar-hide -mx-1 px-1 pb-1">
            <button
              onClick={() => setCat(undefined)}
              className={`shrink-0 px-3.5 h-9 rounded-full text-sm font-medium border transition ${
                !cat ? "bg-foreground text-background border-foreground" : "border-border hover:bg-secondary"
              }`}
            >
              All
            </button>
            {CATEGORIES.map((c) => (
              <button
                key={c.id}
                onClick={() => setCat(c.id)}
                className={`shrink-0 px-3.5 h-9 rounded-full text-sm font-medium border transition flex items-center gap-1.5 ${
                  cat === c.id ? "bg-foreground text-background border-foreground" : "border-border hover:bg-secondary"
                }`}
              >
                <span>{c.icon}</span> {c.name}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-6 grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {isLoading ? (
            Array.from({ length: 6 }).map((_, i) => <ProCardSkeleton key={i} />)
          ) : filtered.length === 0 ? (
            <EmptyPros />
          ) : (
            filtered.map((p) => (
              <ProCard
                key={p.id}
                pro={p}
                isFav={favs.includes(p.id)}
                onToggleFav={() => requestFav(p.id)}
                onBook={() => requestBook(p)}
                onView={() => setDetail(p)}
              />
            ))
          )}
        </div>
      </section>

      <Footer />

      <BookingModal pro={booking} open={!!booking} onOpenChange={(v) => !v && setBooking(null)} onLogin={() => setAuthOpen(true)} />
      <ProDetailModal pro={detail} open={!!detail} onOpenChange={(v) => !v && setDetail(null)} onBook={requestBook} />
      <AuthModal
        open={authOpen}
        onOpenChange={(v) => { setAuthOpen(v); if (!v) setPendingPro(null); }}
        onSuccess={() => { if (pendingPro) { setBooking(pendingPro); setPendingPro(null); } }}
      />
    </>
  );
}
