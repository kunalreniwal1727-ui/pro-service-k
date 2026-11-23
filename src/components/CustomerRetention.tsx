import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { BadgeCheck, BriefcaseBusiness, Heart, MapPin, Repeat2, Star, UserRound, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AuthModal } from "@/components/AuthModal";
import { BookingModal } from "@/components/BookingModal";
import { ProDetailModal } from "@/components/ProDetailModal";
import { useAuth } from "@/lib/auth";
import { useFavoriteIds, useMyFavoriteProfessionals, useMyRepeatProfessionals, useToggleFavorite } from "@/lib/favorites";
import type { ProfessionalSummary, RebookingDefaults } from "@/lib/types";
import { CATEGORIES } from "@/lib/types";
import { toast } from "sonner";
import { BookingChat } from "@/components/BookingChat";

type CustomerRetentionProps = { mode: "all" | "recent" };
type RetentionPro = ProfessionalSummary & { verification_status: string; account_suspended: boolean };

export function CustomerRetention({ mode }: CustomerRetentionProps) {
  const { user } = useAuth();
  const userId = user?.id;
  const { data: favoriteIds = [], isLoading: favoriteIdsLoading, isError: favoriteIdsError, refetch: refetchFavoriteIds } = useFavoriteIds(userId);
  const { data: favorites = [], isLoading: favoritesLoading, isError: favoritesError, refetch: refetchFavorites } = useMyFavoriteProfessionals(userId, mode === "all");
  const { data: repeatPros = [], isLoading: repeatLoading, isError: repeatError, refetch: refetchRepeat } = useMyRepeatProfessionals(userId);
  const favoriteMutation = useToggleFavorite(userId);
  const [selectedPro, setSelectedPro] = useState<ProfessionalSummary | null>(null);
  const [bookingPro, setBookingPro] = useState<ProfessionalSummary | null>(null);
  const [bookingDefaults, setBookingDefaults] = useState<RebookingDefaults | null>(null);
  const [chatPro, setChatPro] = useState<ProfessionalSummary | null>(null);
  const [pendingRebook, setPendingRebook] = useState<{ pro: ProfessionalSummary; defaults: RebookingDefaults | null } | null>(null);
  const [authOpen, setAuthOpen] = useState(false);

  const repeatByPro = useMemo(() => new Map(repeatPros.map((pro) => [pro.id, pro])), [repeatPros]);

  if (!userId) return null;

  const canBook = (pro: RetentionPro) => pro.verification_status === "approved" && pro.available && !pro.account_suspended;
  const startBooking = (pro: RetentionPro, previous?: RebookingDefaults) => {
    if (!canBook(pro)) {
      toast.message("This professional is currently unavailable", {
        description: "You can browse other available professionals in the same service category.",
      });
      return;
    }
    setSelectedPro(null);
    setBookingPro(pro);
    setBookingDefaults(previous ?? null);
  };
  const toggleFavorite = (professionalId: string, isFavorite: boolean) => {
    favoriteMutation.mutate({ professionalId, shouldFavorite: !isFavorite });
  };
  const requestRebookSignIn = () => {
    if (bookingPro) setPendingRebook({ pro: bookingPro, defaults: bookingDefaults });
    setAuthOpen(true);
  };

  return (
    <div className="space-y-8">
      {favoriteIdsError && <RetentionError message="Favorite status couldn’t be loaded." onRetry={() => { void refetchFavoriteIds(); }} />}
      {mode === "all" && (
        <section>
          <div className="mb-4 flex items-end justify-between gap-3">
            <div>
              <h1 className="text-2xl font-extrabold">My Favorite Professionals</h1>
              <p className="mt-1 text-sm text-muted-foreground">Your favorite professionals are ready for your next booking. Keep eligible rewards and service history together through ProService.</p>
            </div>
            <Button asChild variant="outline" className="shrink-0">
              <Link to="/services">Find a professional</Link>
            </Button>
          </div>
          {favoritesError ? (
            <RetentionError message="Your saved professionals couldn’t be loaded." onRetry={() => { void refetchFavorites(); }} />
          ) : favoritesLoading ? (
            <RetentionSkeleton />
          ) : favorites.length === 0 ? (
            <div className="border-y border-border py-10 text-center">
              <Heart className="mx-auto h-7 w-7 text-muted-foreground" />
              <p className="mt-3 font-semibold">No favorites saved yet</p>
              <p className="mt-1 text-sm text-muted-foreground">Save a professional from their card or profile to find them here.</p>
              <Button asChild className="mt-4"><Link to="/services">Browse professionals</Link></Button>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {favorites.map((pro) => {
                const previous = repeatByPro.get(pro.id);
                return (
                  <RetentionCard
                    key={pro.id}
                    pro={pro}
                    isFavorite
                    favoriteBusy={favoriteMutation.isPending || favoriteIdsLoading || favoriteIdsError}
                    previous={previous?.lastBooking}
                    onToggleFavorite={() => toggleFavorite(pro.id, true)}
                    onView={() => setSelectedPro(pro)}
                    onChat={() => setChatPro(pro)}
                    onBook={() => startBooking(pro)}
                    onBookAgain={previous ? () => startBooking(pro, previous.lastBooking) : undefined}
                  />
                );
              })}
            </div>
          )}
        </section>
      )}

      <section>
        <div className="mb-4">
          {mode === "recent" ? (
            <>
              <h2 className="text-lg font-bold">Book a Previous Professional Again</h2>
              <p className="mt-1 text-sm text-muted-foreground">Your most recently completed services, with current prices and availability.</p>
            </>
          ) : (
            <>
              <h2 className="text-lg font-bold">Recently Booked Professionals</h2>
              <p className="mt-1 text-sm text-muted-foreground">Based on your completed bookings.</p>
            </>
          )}
        </div>
        {repeatError ? (
          <RetentionError message="Your completed-service history couldn’t be loaded." onRetry={() => { void refetchRepeat(); }} />
        ) : repeatLoading ? (
          <RetentionSkeleton />
        ) : repeatPros.length === 0 ? (
          <div className="border-y border-border py-8 text-sm text-muted-foreground">
            No completed services yet. Your previous professionals will appear here after a service is completed.
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {repeatPros.map((pro) => {
              const isFavorite = favoriteIds.includes(pro.id);
              return (
                <RetentionCard
                  key={pro.lastBooking.bookingId}
                  pro={pro}
                  isFavorite={isFavorite}
                  favoriteBusy={favoriteMutation.isPending || favoriteIdsLoading || favoriteIdsError}
                  previous={pro.lastBooking}
                  onToggleFavorite={() => toggleFavorite(pro.id, isFavorite)}
                  onView={() => setSelectedPro(pro)}
                  onChat={() => setChatPro(pro)}
                  onBookAgain={() => startBooking(pro, pro.lastBooking)}
                />
              );
            })}
          </div>
        )}
      </section>

      <ProDetailModal
        pro={selectedPro}
        open={Boolean(selectedPro)}
        onOpenChange={(open) => !open && setSelectedPro(null)}
        onChat={(pro) => setChatPro(pro)}
        onBook={(pro) => {
          if (pro.verification_status && typeof pro.account_suspended === "boolean") startBooking(pro as RetentionPro);
        }}
        isFavorite={Boolean(selectedPro && favoriteIds.includes(selectedPro.id))}
        favoriteBusy={favoriteMutation.isPending || favoriteIdsLoading || favoriteIdsError}
        onToggleFavorite={() => selectedPro && toggleFavorite(selectedPro.id, favoriteIds.includes(selectedPro.id))}
      />
      <BookingModal
        pro={bookingPro}
        open={Boolean(bookingPro)}
        initialBooking={bookingDefaults}
        onOpenChange={(open) => {
          if (!open) {
            setBookingPro(null);
            setBookingDefaults(null);
          }
        }}
        onLogin={requestRebookSignIn}
      />
      {userId && chatPro && <BookingChat open onOpenChange={(open) => { if (!open) setChatPro(null); }} currentUserId={userId} professionalId={chatPro.id} title={`Chat with ${chatPro.name}`} />}
      <AuthModal
        open={authOpen}
        onOpenChange={setAuthOpen}
        onSuccess={() => {
          if (pendingRebook) {
            setBookingPro(pendingRebook.pro);
            setBookingDefaults(pendingRebook.defaults);
            setPendingRebook(null);
          }
        }}
      />
    </div>
  );
}

function RetentionCard({
  pro,
  isFavorite,
  favoriteBusy,
  previous,
  onToggleFavorite,
  onView,
  onChat,
  onBook,
  onBookAgain,
}: {
  pro: RetentionPro;
  isFavorite: boolean;
  favoriteBusy: boolean;
  previous?: RebookingDefaults;
  onToggleFavorite: () => void;
  onView: () => void;
  onChat: () => void;
  onBook?: () => void;
  onBookAgain?: () => void;
}) {
  const category = CATEGORIES.find((item) => item.id === pro.category)?.name ?? pro.category;
  const bookable = pro.verification_status === "approved" && pro.available && !pro.account_suspended;
  const status = pro.account_suspended
    ? "Account suspended"
    : pro.verification_status === "rejected"
      ? "Verification rejected"
      : pro.verification_status !== "approved"
        ? "Verification pending"
        : pro.available
          ? "Available"
          : "Currently unavailable";

  return (
    <article className="flex min-w-0 flex-col border border-border bg-card p-4">
      <div className="flex min-w-0 items-start gap-3">
        {pro.photo_url ? (
          <img src={pro.photo_url} alt={pro.name} loading="lazy" className="h-16 w-16 shrink-0 object-cover" />
        ) : (
          <div className="grid h-16 w-16 shrink-0 place-items-center bg-sage text-xl font-bold text-primary">{pro.name.charAt(0).toUpperCase()}</div>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="truncate font-bold">{pro.name}</h3>
              <p className="mt-0.5 truncate text-xs text-muted-foreground">{category}</p>
            </div>
            <Button
              variant="ghost"
              size="icon"
              className="h-9 w-9 shrink-0"
              aria-label={isFavorite ? `Remove ${pro.name} from Favorites` : `Save ${pro.name} to Favorites`}
              aria-pressed={isFavorite}
              disabled={favoriteBusy}
              onClick={onToggleFavorite}
            >
              <Heart className={isFavorite ? "fill-destructive text-destructive" : ""} />
            </Button>
          </div>
          <div className="mt-1 flex items-center gap-1 text-xs">
            <Star className="h-3.5 w-3.5 fill-warning text-warning" />
            <span className="font-semibold">{pro.rating > 0 ? pro.rating.toFixed(1) : "New"}</span>
            <span className="text-muted-foreground">({pro.reviews_count} reviews)</span>
          </div>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5"><BriefcaseBusiness className="h-3.5 w-3.5" />{pro.experience}+ years</span>
        <span className="flex min-w-0 items-center gap-1.5"><MapPin className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{pro.city || "Location not added"}</span></span>
      </div>
      <div className="mt-3 flex items-center justify-between gap-3 border-t border-border pt-3">
        <span className="text-lg font-bold">₹{pro.rate}<span className="text-xs font-normal text-muted-foreground">/hr</span></span>
        <span className={`flex items-center gap-1 text-[11px] font-semibold ${bookable ? "text-success" : "text-muted-foreground"}`}>
          {pro.verification_status === "approved" && !pro.account_suspended ? <BadgeCheck className="h-3.5 w-3.5" /> : <UserRound className="h-3.5 w-3.5" />}
          {status}
        </span>
      </div>
      {previous && <p className="mt-2 text-[11px] text-muted-foreground">Last completed: {previous.date}</p>}
      <div className="mt-4 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        <Button variant="outline" className="min-w-0" onClick={onChat}><MessageCircle className="h-4 w-4" />Chat</Button>
        <Button variant="outline" className="w-full min-w-0 sm:flex-1" onClick={onView}>View profile</Button>
        {onBook && <Button className="w-full min-w-0 sm:flex-1" disabled={!bookable} onClick={onBook}>Book now</Button>}
        {onBookAgain && <Button variant="secondary" className="w-full min-w-0 sm:flex-1" disabled={!bookable} onClick={onBookAgain}><Repeat2 className="h-4 w-4" />Book again</Button>}
      </div>
      {!bookable && (
        <Button asChild variant="link" className="mt-2 h-auto justify-start px-0 text-xs">
          <Link to="/services" search={{ cat: pro.category }}>View similar available professionals</Link>
        </Button>
      )}
    </article>
  );
}

function RetentionSkeleton() {
  return <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-label="Loading professionals">
    {[0, 1, 2].map((item) => <div key={item} className="h-56 animate-pulse border border-border bg-muted" />)}
  </div>;
}

function RetentionError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-y border-border py-5">
      <p className="text-sm text-muted-foreground">{message}</p>
      <Button variant="outline" onClick={onRetry}>Try again</Button>
    </div>
  );
}
