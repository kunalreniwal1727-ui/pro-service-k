import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import {
  Search, Shield, Zap, Sparkles, ArrowRight, Check, Quote, MapPin,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { CATEGORIES, useProfessionals, useFavorites } from "@/lib/store";
import { ProCard } from "@/components/ProCard";
import { BookingModal } from "@/components/BookingModal";
import { AuthModal } from "@/components/AuthModal";
import { Footer } from "@/components/Footer";
import type { Professional } from "@/lib/store";

export const Route = createFileRoute("/")({ component: Home });

function useCounter(target: number, run: boolean) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!run) return;
    let raf = 0;
    const start = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / 1500);
      setN(Math.floor(target * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, run]);
  return n;
}

function Home() {
  const [pros] = useProfessionals();
  const [favs, setFavs] = useFavorites();
  const [booking, setBooking] = useState<Professional | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [query, setQuery] = useState("");
  const navigate = useNavigate();

  const statsRef = useRef<HTMLDivElement>(null);
  const [statsRun, setStatsRun] = useState(false);
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setStatsRun(true), {
      threshold: 0.3,
    });
    if (statsRef.current) io.observe(statsRef.current);
    return () => io.disconnect();
  }, []);
  const c1 = useCounter(12500, statsRun);
  const c2 = useCounter(4800, statsRun);
  const c3 = useCounter(98, statsRun);

  const top = [...pros].sort((a, b) => b.rating - a.rating).slice(0, 6);

  const submitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    navigate({ to: "/services", search: { q: query } as never });
  };

  return (
    <>
      {/* HERO */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-hero pointer-events-none" />
        <div className="absolute -top-32 -left-24 w-96 h-96 bg-primary/20 blur-3xl animate-blob pointer-events-none" />
        <div className="absolute top-20 -right-32 w-[28rem] h-[28rem] bg-accent/20 blur-3xl animate-blob pointer-events-none" style={{ animationDelay: "3s" }} />

        <div className="relative max-w-6xl mx-auto px-6 pt-12 pb-16 md:pt-20 md:pb-28 grid md:grid-cols-2 gap-12 items-center">
          <div className="animate-[fade-up_0.6s_ease-out]">
            <span className="inline-flex items-center gap-2 text-xs font-semibold bg-white/80 backdrop-blur border border-border shadow-soft rounded-full px-3 py-1.5">
              <span className="w-2 h-2 rounded-full bg-success animate-pulse" />
              Trusted by 12,000+ happy homes
            </span>
            <h1 className="mt-5 text-4xl sm:text-5xl md:text-6xl font-extrabold leading-[1.02] tracking-tight">
              Trusted <span className="text-gradient">Home Services</span><br />
              at Your Doorstep.
            </h1>
            <p className="mt-5 text-lg text-muted-foreground max-w-md">
              Cleaning, plumbing, salon, repairs and more — from verified pros near you.
            </p>

            <div className="mt-5 inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/5 px-4 py-2 shadow-soft">
              <span className="grid place-items-center w-6 h-6 rounded-full bg-gradient-primary text-primary-foreground">
                <Zap className="w-3.5 h-3.5" />
              </span>
              <span className="text-sm font-semibold tracking-tight">
                Professional Service Within 30 Minutes 🚀
              </span>
            </div>

            <form
              onSubmit={submitSearch}
              className="mt-7 flex items-center gap-2 p-1.5 bg-card rounded-2xl shadow-float border border-border max-w-lg"
            >
              <div className="flex items-center gap-2 flex-1 px-3">
                <Search className="w-4 h-4 text-muted-foreground" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  className="bg-transparent flex-1 py-3 text-sm outline-none placeholder:text-muted-foreground"
                  placeholder="Search 'deep cleaning', 'AC repair'…"
                />
              </div>
              <Button
                type="submit"
                className="h-11 px-5 rounded-xl bg-gradient-primary text-primary-foreground shadow-soft hover:shadow-glow transition-all"
              >
                Search
              </Button>
            </form>

            <div className="mt-6 flex flex-wrap gap-3">
              <Link to="/services">
                <Button className="h-11 px-5 rounded-xl bg-foreground text-background hover:bg-foreground/90">
                  Book a service <ArrowRight className="w-4 h-4" />
                </Button>
              </Link>
              <Link to="/become-pro">
                <Button variant="outline" className="h-11 px-5 rounded-xl border-border">
                  Become a Pro
                </Button>
              </Link>
            </div>

            <div ref={statsRef} className="mt-10 grid grid-cols-3 gap-4 max-w-md">
              {[
                { v: c1.toLocaleString() + "+", l: "Happy customers" },
                { v: c2.toLocaleString() + "+", l: "Verified pros" },
                { v: c3 + "%", l: "Satisfaction" },
              ].map((s) => (
                <div key={s.l}>
                  <p className="text-2xl md:text-3xl font-extrabold">{s.v}</p>
                  <p className="text-xs text-muted-foreground">{s.l}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Floating UI cards illustration */}
          <div className="relative h-[460px] hidden md:block">
            <div className="absolute inset-0 bg-gradient-primary rounded-[3rem] opacity-90 shadow-float" />
            <div className="absolute top-10 right-8 w-64 bg-card rounded-2xl shadow-float p-4 animate-[float_6s_ease-in-out_infinite]">
              <div className="flex items-center gap-3">
                <img src="https://i.pravatar.cc/100?img=47" className="w-12 h-12 rounded-2xl" />
                <div>
                  <p className="font-semibold text-sm">Sara · Salon</p>
                  <p className="text-xs text-muted-foreground flex items-center gap-1">
                    <Star className="w-3 h-3 fill-warning text-warning" /> 5.0 · 540 reviews
                  </p>
                </div>
              </div>
              <div className="mt-3 flex items-center justify-between">
                <span className="text-[11px] font-semibold px-2 py-1 rounded-full bg-success/10 text-success">
                  Available now
                </span>
                <span className="font-bold text-primary">₹899/hr</span>
              </div>
            </div>

            <div className="absolute bottom-12 left-6 w-72 bg-card rounded-2xl shadow-float p-4 animate-[float_7s_ease-in-out_infinite]" style={{ animationDelay: "1s" }}>
              <p className="text-xs text-muted-foreground">Booking confirmed</p>
              <p className="font-semibold mt-1">Deep cleaning · Tomorrow 10:00</p>
              <div className="mt-3 h-2 rounded-full bg-secondary overflow-hidden">
                <div className="h-full w-2/3 bg-gradient-primary" />
              </div>
              <p className="text-[11px] text-muted-foreground mt-2">Pro on the way · ETA 22 min</p>
            </div>

            <div className="absolute top-44 left-12 w-44 bg-card rounded-2xl shadow-float p-3 animate-[float_8s_ease-in-out_infinite]" style={{ animationDelay: "0.5s" }}>
              <div className="flex items-center gap-2">
                <span className="grid place-items-center w-9 h-9 rounded-xl bg-success/15 text-success">
                  <Check className="w-4 h-4" />
                </span>
                <div>
                  <p className="text-xs text-muted-foreground">Today</p>
                  <p className="font-semibold text-sm">3 jobs done</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* CATEGORIES */}
      <section className="max-w-6xl mx-auto px-6 mt-4">
        <div className="flex items-end justify-between mb-6">
          <div>
            <h2 className="text-2xl md:text-3xl font-bold">Popular categories</h2>
            <p className="text-muted-foreground text-sm mt-1">Tap a category to explore pros</p>
          </div>
        </div>
        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-8 gap-3">
          {CATEGORIES.map((c) => (
            <Link
              key={c.id}
              to="/services"
              search={{ cat: c.id } as never}
              className="group flex flex-col items-center gap-2 p-3 rounded-2xl bg-card border border-border hover-lift"
            >
              <span
                className="grid place-items-center w-12 h-12 rounded-2xl text-2xl group-hover:scale-110 transition-transform"
                style={{ background: c.color }}
              >
                {c.icon}
              </span>
              <span className="text-xs font-medium text-center">{c.name}</span>
            </Link>
          ))}
        </div>
      </section>

      {/* TOP PROS */}
      <section className="max-w-6xl mx-auto px-6 mt-20">
        <div className="flex items-end justify-between mb-6">
          <div>
            <h2 className="text-2xl md:text-3xl font-bold">Top-rated professionals</h2>
            <p className="text-muted-foreground text-sm mt-1">Hand-picked, background-verified pros</p>
          </div>
          <Link to="/services" className="text-sm font-medium text-primary hover:underline hidden sm:inline-flex items-center gap-1">
            View all <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {top.map((p) => (
            <ProCard
              key={p.id}
              pro={p}
              isFav={favs.includes(p.id)}
              onToggleFav={() =>
                setFavs((f) => (f.includes(p.id) ? f.filter((x) => x !== p.id) : [...f, p.id]))
              }
              onBook={() => setBooking(p)}
            />
          ))}
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section className="max-w-6xl mx-auto px-6 mt-24">
        <div className="text-center max-w-xl mx-auto">
          <h2 className="text-2xl md:text-3xl font-bold">Booked in 3 simple steps</h2>
          <p className="text-muted-foreground mt-2">Designed to feel as easy as ordering food.</p>
        </div>
        <div className="mt-10 grid md:grid-cols-3 gap-5">
          {[
            { Icon: Search, title: "Discover", desc: "Browse top-rated pros near you, filtered to your needs." },
            { Icon: Zap, title: "Book instantly", desc: "Pick a slot, set your address — done in 30 seconds." },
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

      {/* REVIEWS */}
      <section className="max-w-6xl mx-auto px-6 mt-24">
        <div className="text-center max-w-xl mx-auto">
          <h2 className="text-2xl md:text-3xl font-bold">Loved by thousands</h2>
          <p className="text-muted-foreground mt-2">Real reviews from real homes.</p>
        </div>
        <div className="mt-10 grid md:grid-cols-3 gap-5">
          {[
            { name: "Aditi R.", role: "Mumbai", text: "Booked a deep clean in 30 seconds. Sparkling results.", img: 32 },
            { name: "Rohan K.", role: "Bengaluru", text: "Plumber arrived in 40 minutes. Saved my Sunday.", img: 14 },
            { name: "Meera S.", role: "Delhi", text: "The salon-at-home experience felt like a 5-star spa.", img: 25 },
          ].map((r) => (
            <div key={r.name} className="rounded-3xl bg-card border border-border shadow-soft p-6 hover-lift">
              <Quote className="w-6 h-6 text-primary/40" />
              <p className="mt-3 text-foreground">{r.text}</p>
              <div className="mt-5 flex items-center gap-3">
                <img src={`https://i.pravatar.cc/80?img=${r.img}`} className="w-10 h-10 rounded-full" />
                <div>
                  <p className="text-sm font-semibold">{r.name}</p>
                  <p className="text-xs text-muted-foreground">{r.role}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* TRUST */}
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

      <BookingModal
        pro={booking}
        open={!!booking}
        onOpenChange={(v) => !v && setBooking(null)}
        onLogin={() => setAuthOpen(true)}
      />
      <AuthModal open={authOpen} onOpenChange={setAuthOpen} />
    </>
  );
}
