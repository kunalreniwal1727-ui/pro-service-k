import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { Search, ShieldCheck, Zap, ArrowRight, CalendarCheck, MessageCircle, UserRoundCheck, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CATEGORIES, type ProfessionalSummary } from "@/lib/types";
import { ProCard, ProCardSkeleton, EmptyPros } from "@/components/ProCard";
import { BookingModal } from "@/components/BookingModal";
import { ProDetailModal } from "@/components/ProDetailModal";
import { BookingChat } from "@/components/BookingChat";
import { AuthModal } from "@/components/AuthModal";
import heroAsset from "@/assets/home-services-hero.webp.asset.json";
import { ServiceCategories } from "@/components/ServiceCategories";
import { PromoCarousel } from "@/components/PromoCarousel";
import { useProfessionalsQuery } from "@/lib/queries";
import { useAuth } from "@/lib/auth";
import { toast } from "sonner";
import { useFavoriteIds, useToggleFavorite } from "@/lib/favorites";

export const Route = createFileRoute("/")({
  component: Home,
  head: () => ({
    meta: [
      { title: "Your Home, In Good Hands | ProService" },
      { name: "description", content: "Find and book trusted home-service professionals for cleaning, plumbing, salon, repairs, and more." },
      { property: "og:title", content: "Your Home, In Good Hands | ProService" },
      { property: "og:description", content: "Find and book trusted home-service professionals for cleaning, plumbing, salon, repairs, and more." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function Home() {
  const { user } = useAuth();
  const { data: pros = [], isLoading, isError: professionalsError, refetch: refetchProfessionals } = useProfessionalsQuery();
  const favoriteIds = useFavoriteIds(user?.id);
  const favoriteMutation = useToggleFavorite(user?.id);
  const [booking, setBooking] = useState<ProfessionalSummary | null>(null);
  const [detail, setDetail] = useState<ProfessionalSummary | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [pendingPro, setPendingPro] = useState<ProfessionalSummary | null>(null);
  const [chatPro, setChatPro] = useState<ProfessionalSummary | null>(null);
  const [pendingChatPro, setPendingChatPro] = useState<ProfessionalSummary | null>(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [pendingFavoriteId, setPendingFavoriteId] = useState<string | null>(null);
  const [favoriteToSave, setFavoriteToSave] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [city, setCity] = useState("");
  const navigate = useNavigate();

  useEffect(() => {
    if (!user?.id || !favoriteToSave) return;
    favoriteMutation.mutate({ professionalId: favoriteToSave, shouldFavorite: true });
    setFavoriteToSave(null);
  }, [favoriteMutation.mutate, favoriteToSave, user?.id]);

  const requestBook = (p: ProfessionalSummary) => {
    if (!user) {
      setPendingPro(p);
      setAuthOpen(true);
      toast.message("Sign in to continue booking", { description: `Booking ${p.name} — login to confirm your slot.` });
      return;
    }
    setBooking(p);
  };

  const requestChat = (p: ProfessionalSummary) => {
    if (!user) {
      setPendingChatPro(p);
      setAuthOpen(true);
      toast.message("Sign in to message this professional");
      return;
    }
    setChatPro(p);
    setChatOpen(true);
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

  const top = [...pros].slice(0, 6);

  const submitSearch = (e: FormEvent) => {
    e.preventDefault();
    navigate({ to: "/services", search: { q: query, cat: category || undefined, city: city || undefined } });
  };

  return (
    <>
      <section className="relative isolate overflow-hidden border-b border-border bg-surface">
        <img src={heroAsset.url} alt="A home-care professional at work in a bright apartment" className="hero-photo absolute inset-0 h-full w-full object-cover" fetchPriority="high" />
        <div className="hero-wash absolute inset-0" />
        <div className="page-container relative pb-10 pt-44 sm:pb-14 sm:pt-32 md:py-16 lg:py-20">
          <div className="max-w-xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-border bg-surface/90 px-3 py-2 text-xs font-semibold"><ShieldCheck className="h-4 w-4 text-primary" /> Home care, with confidence</span>
            <h1 className="mt-5 text-4xl font-extrabold leading-[1.1] sm:text-5xl lg:text-6xl">Your Home,<br /><span className="text-primary">In Good Hands.</span></h1>
            <p className="mt-5 max-w-sm text-sm leading-relaxed text-foreground sm:text-base">Find verified professionals for cleaning, repairs, and the everyday care your home deserves.</p>
          </div>
          <form onSubmit={submitSearch} className="mt-7 grid max-w-2xl grid-cols-2 gap-2 rounded-lg border border-border bg-surface p-2 shadow-card md:grid-cols-[140px_140px_minmax(0,1fr)_auto] md:gap-0">
            <select aria-label="Service category" value={category} onChange={(e) => setCategory(e.target.value)} className="min-w-0 bg-transparent px-2 py-3 text-xs font-semibold outline-none md:border-r md:border-border"><option value="">All services</option>{CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
            <div className="flex min-w-0 items-center gap-1 px-2 md:border-r md:border-border"><MapPin className="h-4 w-4 shrink-0 text-primary" /><input aria-label="Your city" value={city} onChange={(e) => setCity(e.target.value)} placeholder="Your city" className="w-full min-w-0 bg-transparent py-3 text-xs outline-none" /></div>
            <input aria-label="Search services" value={query} onChange={(e) => setQuery(e.target.value)} className="min-w-0 bg-transparent px-3 py-3 text-xs outline-none" placeholder="Search for services…" />
            <Button type="submit" className="h-11 rounded-lg px-5"><Search className="h-4 w-4" /> Search</Button>
          </form>
          <div className="mt-6 flex flex-wrap gap-x-5 gap-y-3 text-[11px] font-medium sm:text-xs">{[{ Icon: ShieldCheck, label: "Verified professionals" }, { Icon: CalendarCheck, label: "Easy booking" }, { Icon: MessageCircle, label: "Booking updates" }].map(({ Icon, label }) => <span key={label} className="flex items-center gap-2"><Icon className="h-4 w-4 text-primary" />{label}</span>)}</div>
        </div>
      </section>
      <ServiceCategories />

      <section className="page-container py-8">
        <div className="flex items-end justify-between mb-6">
          <div>
            <h2 className="text-2xl md:text-3xl font-bold">Top professionals</h2>
            <p className="text-muted-foreground text-sm mt-1">Skilled. Verified. Ready to help.</p>
          </div>
          <Link to="/services" className="text-sm font-medium text-primary hover:underline hidden sm:inline-flex items-center gap-1">
            View all <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {professionalsError ? (
            <div className="col-span-full flex flex-wrap items-center justify-between gap-3 border-y border-border py-6">
              <p className="text-sm text-muted-foreground">Professionals couldn’t be loaded.</p>
              <Button variant="outline" onClick={() => { void refetchProfessionals(); }}>Try again</Button>
            </div>
          ) : isLoading ? (
            Array.from({ length: 3 }).map((_, i) => <ProCardSkeleton key={i} />)
          ) : top.length === 0 ? (
            <EmptyPros />
          ) : (
            top.map((p) => (
              <ProCard key={p.id} pro={p}
                isFav={favoriteIds.data?.includes(p.id) ?? false}
                isFavBusy={Boolean(user && (favoriteIds.isLoading || favoriteMutation.isPending))}
                onToggleFav={() => requestFav(p.id)}
                onBook={() => requestBook(p)}
                onChat={() => requestChat(p)}
                onView={() => setDetail(p)} />
            ))
          )}
        </div>
      </section>

      <PromoCarousel />
      <section className="mt-12 border-y border-border bg-sage">
        <div className="page-container grid gap-10 py-12 lg:grid-cols-[1fr_2fr]">
          <div><span className="text-xs font-bold text-primary">A SIMPLER EVERYDAY</span><h2 className="mt-3 text-3xl font-bold">Home care,<br />without the hassle.</h2><Button asChild variant="link" className="mt-5 px-0"><Link to="/services">Find a service <ArrowRight /></Link></Button></div>
          <div className="grid gap-7 sm:grid-cols-3">{[{ Icon: Search, title: "Find your pro", desc: "Compare profiles, skills, and real customer reviews." }, { Icon: CalendarCheck, title: "Choose your time", desc: "Share your address and send a booking request." }, { Icon: UserRoundCheck, title: "You’re in good hands", desc: "Follow updates and verify arrival with your service code." }].map(({ Icon, title, desc }, i) => <div key={title}><div className="flex items-center justify-between border-b border-primary/20 pb-4"><Icon className="h-6 w-6 text-primary" /><span className="text-xs font-bold text-primary">0{i + 1}</span></div><h3 className="mt-4 font-bold">{title}</h3><p className="mt-2 text-xs leading-relaxed text-muted-foreground">{desc}</p></div>)}</div>
        </div>
      </section>
      <section className="page-container grid gap-7 py-14 md:grid-cols-2 md:items-center">
        <div><ShieldCheck className="h-7 w-7 text-primary" /><h2 className="mt-4 text-3xl font-bold">Why book through ProService?</h2><p className="mt-3 max-w-lg text-sm leading-relaxed text-muted-foreground">Verified professionals, organized service history, transparent booking prices, and support for services requested through the platform.</p></div>
        <div className="grid gap-4 sm:grid-cols-2">{["Identity verification", "Verified service reviews", "Service history available", "Booking support available"].map((t) => <div key={t} className="flex items-center gap-3 border-b border-border py-4 text-sm font-semibold"><ShieldCheck className="h-5 w-5 shrink-0 text-primary" />{t}</div>)}<Button asChild variant="link" className="justify-start px-0"><Link to="/trust">Our approach to safety <ArrowRight /></Link></Button></div>
      </section>

      <BookingModal
        pro={booking}
        open={!!booking}
        onOpenChange={(v) => !v && setBooking(null)}
        onLogin={() => { if (booking) setPendingPro(booking); setAuthOpen(true); }}
      />
      <ProDetailModal pro={detail} open={!!detail} onOpenChange={(v) => !v && setDetail(null)} onBook={requestBook} onChat={requestChat} isFavorite={Boolean(detail && favoriteIds.data?.includes(detail.id))} favoriteBusy={Boolean(user && (favoriteIds.isLoading || favoriteMutation.isPending))} onToggleFavorite={() => detail && requestFav(detail.id)} />
      {user && chatPro && <BookingChat open={chatOpen} onOpenChange={(open) => { setChatOpen(open); if (!open) setChatPro(null); }} currentUserId={user.id} professionalId={chatPro.id} title={`Chat with ${chatPro.name}`} />}
      <AuthModal
        open={authOpen}
        onOpenChange={(v) => { setAuthOpen(v); if (!v) { setPendingPro(null); setPendingFavoriteId(null); setPendingChatPro(null); } }}
        onSuccess={() => {
          if (pendingPro) { setBooking(pendingPro); setPendingPro(null); }
          if (pendingFavoriteId) setFavoriteToSave(pendingFavoriteId);
          if (pendingChatPro) { setChatPro(pendingChatPro); setChatOpen(true); setPendingChatPro(null); }
        }}
      />
    </>
  );
}
