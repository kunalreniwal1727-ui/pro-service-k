import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { MapPin, Navigation, Search, SlidersHorizontal, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CATEGORIES, type ProfessionalSummary } from "@/lib/types";
import { ProCard, ProCardSkeleton, EmptyPros } from "@/components/ProCard";
import { BookingModal } from "@/components/BookingModal";
import { ProDetailModal } from "@/components/ProDetailModal";
import { AuthModal } from "@/components/AuthModal";
import { BookingChat } from "@/components/BookingChat";
import { useProfessionalsQuery } from "@/lib/queries";
import { useAuth } from "@/lib/auth";
import { useFavoriteIds, useToggleFavorite } from "@/lib/favorites";
import { requestCurrentLocation, useNearbyProfessionals, type Coordinates } from "@/lib/location";
import { toast } from "sonner";

type ServicesSearch = { q?: string; cat?: string; city?: string };

export const Route = createFileRoute("/services")({
  component: Services,
  head: () => ({
    meta: [
      { title: "Find Home Services and Nearby Pros | ProService" },
      { name: "description", content: "Browse real home-service professionals, compare profiles and reviews, and find opted-in nearby professionals." },
      { property: "og:title", content: "Find Home Services and Nearby Pros | ProService" },
      { property: "og:description", content: "Browse real home-service professionals, compare profiles and reviews, and find opted-in nearby professionals." },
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
  const [mode, setMode] = useState<"all" | "nearby" | "quick">("all");
  const [coordinates, setCoordinates] = useState<Coordinates | null>(null);
  const [locationBusy, setLocationBusy] = useState(false);
  const [locationMessage, setLocationMessage] = useState("");
  const [booking, setBooking] = useState<ProfessionalSummary | null>(null);
  const [bookingRequestType, setBookingRequestType] = useState<"standard" | "quick">("standard");
  const [detail, setDetail] = useState<ProfessionalSummary | null>(null);
  const [chatPro, setChatPro] = useState<ProfessionalSummary | null>(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [pendingPro, setPendingPro] = useState<ProfessionalSummary | null>(null);
  const [pendingRequestType, setPendingRequestType] = useState<"standard" | "quick">("standard");
  const [pendingChatPro, setPendingChatPro] = useState<ProfessionalSummary | null>(null);
  const [pendingFavoriteId, setPendingFavoriteId] = useState<string | null>(null);
  const [favoriteToSave, setFavoriteToSave] = useState<string | null>(null);
  const [q, setQ] = useState(search.q ?? "");
  const [cat, setCat] = useState<string | undefined>(search.cat);
  const [city, setCity] = useState(search.city ?? "");
  const [available, setAvailable] = useState(false);
  const [sort, setSort] = useState<"rating" | "price-low" | "price-high" | "distance">("rating");
  const nearbyPros = useNearbyProfessionals(coordinates, cat ?? null, mode === "quick");

  const locate = async () => {
    setLocationBusy(true);
    setLocationMessage("");
    try {
      setCoordinates(await requestCurrentLocation());
    } catch (error) {
      const message = error instanceof Error ? error.message : "Couldn’t get your location. Browse by city instead.";
      setLocationMessage(message);
      toast.message(message);
    } finally {
      setLocationBusy(false);
    }
  };

  const chooseMode = (next: "all" | "nearby" | "quick") => {
    setMode(next);
    setSort(next === "all" ? "rating" : "distance");
    if (next !== "all" && !coordinates) void locate();
  };

  const requestBook = (pro: ProfessionalSummary, requestType: "standard" | "quick" = "standard") => {
    if (!user) {
      setPendingPro(pro);
      setPendingRequestType(requestType);
      setAuthOpen(true);
      toast.message("Sign in to continue booking", { description: `${requestType === "quick" ? "Quick Service request" : "Booking"} for ${pro.name}.` });
      return;
    }
    setBookingRequestType(requestType);
    setBooking(pro);
  };

  const requestChat = (pro: ProfessionalSummary) => {
    if (!user) {
      setPendingChatPro(pro);
      setAuthOpen(true);
      toast.message("Sign in to message this professional");
      return;
    }
    setChatPro(pro);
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

  useEffect(() => {
    if (!user?.id || !favoriteToSave) return;
    favoriteMutation.mutate({ professionalId: favoriteToSave, shouldFavorite: true });
    setFavoriteToSave(null);
  }, [favoriteMutation.mutate, favoriteToSave, user?.id]);

  const filtered = useMemo(() => {
    let list = [...(mode === "all" ? pros : coordinates ? nearbyPros.data ?? [] : [])];
    if (cat) list = list.filter((pro) => pro.category === cat);
    if (q) {
      const term = q.toLowerCase();
      list = list.filter((pro) => pro.name.toLowerCase().includes(term) || pro.city.toLowerCase().includes(term)
        || pro.bio.toLowerCase().includes(term) || pro.skills.some((skill) => skill.toLowerCase().includes(term))
        || pro.category.toLowerCase().includes(term));
    }
    if (city) list = list.filter((pro) => pro.city.toLowerCase().includes(city.toLowerCase()));
    if (available) list = list.filter((pro) => pro.available);
    if (sort === "rating") list.sort((a, b) => b.rating - a.rating);
    if (sort === "price-low") list.sort((a, b) => a.rate - b.rate);
    if (sort === "price-high") list.sort((a, b) => b.rate - a.rate);
    if (sort === "distance") list.sort((a, b) => (a.approximate_distance_km ?? Number.POSITIVE_INFINITY) - (b.approximate_distance_km ?? Number.POSITIVE_INFINITY));
    return list;
  }, [pros, nearbyPros.data, mode, coordinates, cat, q, city, available, sort]);

  const listLoading = mode === "all" ? isLoading : Boolean(coordinates && nearbyPros.isLoading);
  const listError = mode === "all" ? professionalsError : Boolean(coordinates && nearbyPros.isError);
  const retryList = mode === "all" ? refetchProfessionals : nearbyPros.refetch;

  return (
    <>
      <section className="page-container pb-12">
        <div className="page-heading"><p className="mb-2 text-xs font-bold text-primary">HOME SERVICES</p><h1>Find your next helping hand.</h1><p>{listError ? "Professionals couldn’t be loaded." : listLoading ? "Loading professionals…" : `${filtered.length} professional${filtered.length !== 1 ? "s" : ""} found`}</p><p className="text-xs">Verified professionals · Service history · Support for platform bookings</p></div>
        <div className="mb-6 flex flex-wrap items-center gap-2 border-b border-border pb-4" role="group" aria-label="Professional search mode">
          <Button variant={mode === "all" ? "secondary" : "outline"} onClick={() => chooseMode("all")}>All services</Button>
          <Button variant={mode === "nearby" ? "secondary" : "outline"} onClick={() => chooseMode("nearby")}><Navigation className="h-4 w-4" />Nearby</Button>
          <Button variant={mode === "quick" ? "secondary" : "outline"} onClick={() => chooseMode("quick")}><Zap className="h-4 w-4" />Quick Service</Button>
          {mode !== "all" && <Button variant="ghost" onClick={() => void locate()} disabled={locationBusy}>{locationBusy ? "Getting location…" : "Use my location"}</Button>}
          {mode !== "all" && coordinates && <span className="text-xs text-muted-foreground">Approximate straight-line distance only; no arrival time is promised.</span>}
        </div>
        {mode !== "all" && !coordinates && <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-y border-border py-4"><p role="status" className="text-sm text-muted-foreground">{locationMessage || (mode === "quick" ? "Quick Service matching needs a current location. Enter a city to browse standard bookings instead." : "Allow location access to see professionals who opted into nearby discovery. You can browse all services by city without it.")}</p><Button variant="outline" onClick={() => void locate()} disabled={locationBusy}><MapPin className="h-4 w-4" />{locationBusy ? "Getting location…" : "Use current location"}</Button></div>}
        <div className="grid gap-7 lg:grid-cols-[220px_minmax(0,1fr)]">
          <aside className="min-w-0 lg:border-r lg:border-border lg:pr-6">
            <div className="mb-4 flex items-center justify-between"><h2 className="flex items-center gap-2 text-sm font-bold"><SlidersHorizontal className="h-4 w-4 text-primary" />Filters</h2><Button variant="link" className="h-auto p-0 text-xs" onClick={() => { setQ(""); setCat(undefined); setCity(""); setAvailable(false); setSort(mode === "all" ? "rating" : "distance"); }}>Reset</Button></div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
              <label className="text-xs font-semibold">Search<div className="relative mt-2"><Search className="absolute left-3 top-3.5 h-4 w-4 text-muted-foreground" /><Input value={q} onChange={(event) => setQ(event.target.value)} placeholder="Service or skill" className="h-11 pl-9" /></div></label>
              <label className="text-xs font-semibold">City<Input value={city} onChange={(event) => setCity(event.target.value)} placeholder="Any city" className="mt-2 h-11" /></label>
              <label className="text-xs font-semibold">Sort by<select aria-label="Sort professionals" value={sort} onChange={(event) => { const value = event.target.value; if (value === "rating" || value === "price-low" || value === "price-high" || value === "distance") setSort(value); }} className="mt-2 h-11 w-full rounded-lg border border-input bg-surface px-3 text-sm"><option value="rating">Top rated</option><option value="price-low">Price: low to high</option><option value="price-high">Price: high to low</option>{mode !== "all" && <option value="distance">Nearest</option>}</select></label>
              <label className="flex items-center gap-2 text-xs font-medium"><input type="checkbox" checked={available} onChange={(event) => setAvailable(event.target.checked)} className="accent-primary" />Available now</label>
            </div>
            <div className="mt-6 border-t border-border pt-4"><h3 className="mb-3 text-xs font-bold">Categories</h3><div className="grid grid-cols-2 gap-1 sm:grid-cols-3 lg:grid-cols-1"><Button variant="ghost" onClick={() => setCat(undefined)} className={`justify-start text-xs ${!cat ? "bg-sage text-primary" : "text-muted-foreground"}`}>All services</Button>{CATEGORIES.map((category) => <Button key={category.id} variant="ghost" onClick={() => setCat(category.id)} className={`justify-start text-xs ${cat === category.id ? "bg-sage text-primary" : "text-muted-foreground"}`}>{category.name}</Button>)}</div></div>
          </aside>
          <div className="min-w-0">
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {listError ? (
                <div className="col-span-full flex flex-wrap items-center justify-between gap-3 border-y border-border py-6"><p className="text-sm text-muted-foreground">Try loading the professional list again.</p><Button variant="outline" onClick={() => { void retryList(); }}>Try again</Button></div>
              ) : listLoading ? Array.from({ length: 6 }).map((_, index) => <ProCardSkeleton key={index} />)
                : filtered.length === 0 ? mode === "all" ? <EmptyPros /> : (
                  <div className="col-span-full border-y border-border py-10 text-center"><MapPin className="mx-auto h-7 w-7 text-muted-foreground" /><p className="mt-3 font-semibold">No professionals match this location right now</p><p className="mt-1 text-sm text-muted-foreground">Nearby results include only verified professionals sharing a fresh location. Try again or browse all services.</p><Button variant="outline" className="mt-4" onClick={() => chooseMode("all")}>Browse all services</Button></div>
                ) : filtered.map((professional) => (
                  <ProCard
                    key={professional.id}
                    pro={professional}
                    isFav={favoriteIds.data?.includes(professional.id) ?? false}
                    isFavBusy={Boolean(user && (favoriteIds.isLoading || favoriteMutation.isPending))}
                    onToggleFav={() => requestFav(professional.id)}
                    onBook={() => requestBook(professional, mode === "quick" ? "quick" : "standard")}
                    quickRequest={mode === "quick"}
                    onChat={() => requestChat(professional)}
                    onView={() => setDetail(professional)}
                  />
                ))}
            </div>
          </div>
        </div>
      </section>

      <BookingModal pro={booking} requestType={bookingRequestType} open={Boolean(booking)} onOpenChange={(open) => !open && setBooking(null)} onLogin={() => { if (booking) { setPendingPro(booking); setPendingRequestType(bookingRequestType); } setAuthOpen(true); }} />
      <ProDetailModal pro={detail} open={Boolean(detail)} onOpenChange={(open) => !open && setDetail(null)} onBook={requestBook} onQuickBook={(professional) => requestBook(professional, "quick")} onChat={requestChat} isFavorite={Boolean(detail && favoriteIds.data?.includes(detail.id))} favoriteBusy={Boolean(user && (favoriteIds.isLoading || favoriteMutation.isPending))} onToggleFavorite={() => detail && requestFav(detail.id)} />
      {user && chatPro && <BookingChat open={chatOpen} onOpenChange={(open) => { setChatOpen(open); if (!open) setChatPro(null); }} currentUserId={user.id} professionalId={chatPro.id} title={`Chat with ${chatPro.name}`} />}
      <AuthModal
        open={authOpen}
        onOpenChange={(open) => { setAuthOpen(open); if (!open) { setPendingPro(null); setPendingFavoriteId(null); setPendingChatPro(null); } }}
        onSuccess={() => {
          if (pendingPro) { setBooking(pendingPro); setBookingRequestType(pendingRequestType); setPendingPro(null); }
          if (pendingFavoriteId) setFavoriteToSave(pendingFavoriteId);
          if (pendingChatPro) { setChatPro(pendingChatPro); setChatOpen(true); setPendingChatPro(null); }
        }}
      />
    </>
  );
}
