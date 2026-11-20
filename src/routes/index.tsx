import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Search, Shield, Zap, Sparkles, ArrowRight, Check, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CATEGORIES, type Professional } from "@/lib/types";
import { ProCard, ProCardSkeleton, EmptyPros } from "@/components/ProCard";
import { BookingModal } from "@/components/BookingModal";
import { ProDetailModal } from "@/components/ProDetailModal";
import { AuthModal } from "@/components/AuthModal";
import { Footer } from "@/components/Footer";
import { PromoCarousel } from "@/components/PromoCarousel";
import { useProfessionalsQuery } from "@/lib/queries";
import { useAuth } from "@/lib/auth";
import { toast } from "sonner";

export const Route = createFileRoute("/")({
  component: Home,
  head: () => ({
    meta: [
      { title: "Trusted Home Services at Your Doorstep | ProService" },
      { name: "description", content: "Find and book trusted home-service professionals for cleaning, plumbing, salon, repairs, and more." },
      { property: "og:title", content: "Trusted Home Services at Your Doorstep | ProService" },
      { property: "og:description", content: "Find and book trusted home-service professionals for cleaning, plumbing, salon, repairs, and more." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function Home() {
  const { user } = useAuth();
  const { data: pros = [], isLoading } = useProfessionalsQuery();
  const [favs, setFavs] = useState<string[]>([]);
  const [booking, setBooking] = useState<Professional | null>(null);
  const [detail, setDetail] = useState<Professional | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [pendingPro, setPendingPro] = useState<Professional | null>(null);
  const [query, setQuery] = useState("");
  const navigate = useNavigate();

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

  const top = [...pros].slice(0, 6);

  const submitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    navigate({ to: "/services", search: { q: query } as never });
  };

  return (
    <>
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-hero pointer-events-none" />
        <div className="absolute -top-32 -left-24 w-96 h-96 bg-primary/20 blur-3xl animate-blob pointer-events-none" />
        <div className="absolute top-20 -right-32 w-[28rem] h-[28rem] bg-accent/20 blur-3xl animate-blob pointer-events-none" style={{ animationDelay: "3s" }} />

        <div className="relative max-w-4xl mx-auto px-6 pt-16 pb-20 md:pt-28 md:pb-32 text-center">
          <span className="inline-flex items-center gap-2 text-xs font-semibold bg-white/80 backdrop-blur border border-border shadow-soft rounded-full px-3 py-1.5 animate-[fade-up_0.5s_ease-out]">
            <span className="w-2 h-2 rounded-full bg-success animate-pulse" />
            Verified pros · Background-checked · Insured
          </span>

          <h1 className="mt-6 text-4xl sm:text-6xl md:text-7xl font-extrabold leading-[1.02] tracking-tight animate-[fade-up_0.6s_ease-out]">
            Trusted <span className="text-gradient">Home Services</span>
            <br className="hidden sm:block" /> at Your Doorstep.
          </h1>

          <p className="mt-5 text-base md:text-lg text-muted-foreground max-w-xl mx-auto animate-[fade-up_0.7s_ease-out]">
            Cleaning, plumbing, salon, repairs and more — from verified pros near you.
          </p>

          <div className="mt-6 inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/5 px-4 py-2 shadow-soft animate-[fade-up_0.75s_ease-out]">
            <span className="grid place-items-center w-6 h-6 rounded-full bg-gradient-primary text-primary-foreground">
              <Zap className="w-3.5 h-3.5" />
            </span>
            <span className="text-sm font-semibold tracking-tight">
              Professional Service Within 30 Minutes 🚀
            </span>
          </div>

          <form onSubmit={submitSearch}
            className="mt-10 mx-auto max-w-3xl bg-card rounded-3xl shadow-float border border-border p-2 md:p-2.5 flex flex-col md:flex-row items-stretch md:items-center gap-2 animate-[fade-up_0.85s_ease-out]">
            <div className="flex items-center gap-3 flex-1 px-4 md:px-5 py-2">
              <Search className="w-5 h-5 text-muted-foreground shrink-0" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="bg-transparent flex-1 py-3 text-base outline-none placeholder:text-muted-foreground"
                placeholder="Search cleaning, AC repair, salon, plumbing..."
              />
            </div>
            <Button type="submit" className="h-14 px-8 rounded-2xl bg-gradient-primary text-primary-foreground shadow-soft hover:shadow-glow transition-all text-base font-semibold">
              <Search className="w-5 h-5" /> Search
            </Button>
          </form>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-2 animate-[fade-up_0.95s_ease-out]">
            <span className="text-xs font-semibold text-muted-foreground mr-1">Popular:</span>
            {["Cleaning", "AC Repair", "Electrician", "Salon", "Plumbing"].map((tag) => (
              <button key={tag} onClick={() => navigate({ to: "/services", search: { q: tag } as never })}
                className="px-4 py-2 rounded-full text-sm font-medium bg-card border border-border hover:border-primary/40 hover:bg-primary/5 hover:text-primary transition-all shadow-soft">
                {tag}
              </button>
            ))}
          </div>
        </div>
      </section>

      <PromoCarousel />

      <section className="max-w-6xl mx-auto px-6 mt-4">
        <div className="flex items-end justify-between mb-6">
          <div>
            <h2 className="text-2xl md:text-3xl font-bold">Popular categories</h2>
            <p className="text-muted-foreground text-sm mt-1">Tap a category to explore pros</p>
          </div>
        </div>
        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-8 gap-3">
          {CATEGORIES.map((c) => (
            <Link key={c.id} to="/services" search={{ cat: c.id } as never}
              className="group flex flex-col items-center gap-2 p-3 rounded-2xl bg-card border border-border hover-lift">
              <span className="grid place-items-center w-12 h-12 rounded-2xl text-2xl group-hover:scale-110 transition-transform" style={{ background: c.color }}>
                {c.icon}
              </span>
              <span className="text-xs font-medium text-center">{c.name}</span>
            </Link>
          ))}
        </div>
      </section>

      <section className="max-w-6xl mx-auto px-6 mt-20">
        <div className="flex items-end justify-between mb-6">
          <div>
            <h2 className="text-2xl md:text-3xl font-bold">Top professionals</h2>
            <p className="text-muted-foreground text-sm mt-1">Hand-picked, background-verified pros</p>
          </div>
          <Link to="/services" className="text-sm font-medium text-primary hover:underline hidden sm:inline-flex items-center gap-1">
            View all <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {isLoading ? (
            Array.from({ length: 3 }).map((_, i) => <ProCardSkeleton key={i} />)
          ) : top.length === 0 ? (
            <EmptyPros />
          ) : (
            top.map((p) => (
              <ProCard key={p.id} pro={p}
                isFav={favs.includes(p.id)}
                onToggleFav={() => requestFav(p.id)}
                onBook={() => requestBook(p)}
                onView={() => setDetail(p)} />
            ))
          )}
        </div>
      </section>

      <section className="max-w-6xl mx-auto px-6 mt-24">
        <div className="text-center max-w-xl mx-auto">
          <h2 className="text-2xl md:text-3xl font-bold">Booked in 3 simple steps</h2>
          <p className="text-muted-foreground mt-2">Designed to feel as easy as ordering food.</p>
        </div>
        <div className="mt-10 grid md:grid-cols-3 gap-5">
          {[
            { Icon: Search, title: "Discover", desc: "Browse top-rated pros near you, filtered to your needs." },
            { Icon: Zap, title: "Book instantly", desc: "Pick a slot, set your address — done in seconds." },
            { Icon: Sparkles, title: "Relax & enjoy", desc: "Verified pros arrive on time. Pay only when you're happy." },
          ].map((s, i) => (
            <div key={s.title} className="rounded-3xl bg-card border border-border shadow-soft p-6 hover-lift">
              <div className="flex items-center gap-3">
                <span className="grid place-items-center w-11 h-11 rounded-2xl bg-gradient-primary text-primary-foreground">
                  <s.Icon className="w-5 h-5" />
                </span>
                <span className="text-xs font-bold text-muted-foreground">STEP 0{i + 1}</span>
              </div>
              <h3 className="mt-4 text-lg font-bold">{s.title}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{s.desc}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="max-w-6xl mx-auto px-6 mt-24">
        <div className="rounded-[2rem] overflow-hidden bg-gradient-primary text-primary-foreground p-10 md:p-14 grid md:grid-cols-2 gap-8 items-center shadow-float relative">
          <div className="absolute -top-10 -right-10 w-72 h-72 bg-white/10 rounded-full blur-3xl" />
          <div className="relative">
            <span className="inline-flex items-center gap-2 text-xs font-semibold bg-white/15 rounded-full px-3 py-1.5">
              <Shield className="w-3 h-3" /> Trust & Safety
            </span>
            <h2 className="mt-4 text-3xl md:text-4xl font-extrabold">Verified pros. Guaranteed work.</h2>
            <p className="mt-3 text-white/85 max-w-md">
              Every professional is background-checked. Every booking is insured. If you're not happy, we make it right.
            </p>
          </div>
          <div className="relative grid grid-cols-2 gap-3">
            {["Background-checked", "Insurance covered", "On-time guarantee", "Money-back promise"].map((t) => (
              <div key={t} className="flex items-center gap-2 bg-white/10 backdrop-blur rounded-xl p-3">
                <Check className="w-4 h-4" /> <span className="text-sm font-medium">{t}</span>
              </div>
            ))}
          </div>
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
