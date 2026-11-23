import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { CATEGORIES, type ProfessionalSummary } from "@/lib/types";
import { ReviewsList } from "./ReviewsList";
import { MapPin, Star, ShieldCheck, Calendar, Heart, MessageCircle, Zap } from "lucide-react";

export function ProDetailModal({
  pro,
  open,
  onOpenChange,
  onBook,
  onChat,
  onQuickBook,
  isFavorite = false,
  favoriteBusy = false,
  onToggleFavorite,
}: {
  pro: ProfessionalSummary | null;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onBook: (pro: ProfessionalSummary) => void;
  onChat?: (pro: ProfessionalSummary) => void;
  onQuickBook?: (pro: ProfessionalSummary) => void;
  isFavorite?: boolean;
  favoriteBusy?: boolean;
  onToggleFavorite?: () => void;
}) {
  if (!pro) return null;
  const cat = CATEGORIES.find((c) => c.id === pro.category);
  const canBook = pro.available && (!pro.verification_status || pro.verification_status === "approved") && !pro.account_suspended;
  const canQuickBook = canBook && pro.is_online === true && pro.quick_service_enabled === true && typeof pro.approximate_distance_km === "number";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl max-h-[90vh] p-0 overflow-hidden rounded-lg">
        <div className="overflow-y-auto max-h-[90vh]">
          <div className="px-5 pt-8 sm:px-7">
            <div className="flex items-start gap-4">
              {pro.photo_url ? (
                <img
                  src={pro.photo_url}
                  alt={pro.name}
                  className="w-20 h-24 rounded-lg object-cover shrink-0"
                />
              ) : (
                <div className="w-20 h-24 rounded-lg bg-primary text-primary-foreground grid place-items-center text-3xl font-bold shrink-0">
                  {pro.name.charAt(0).toUpperCase()}
                </div>
              )}
              <div className="pb-1 flex-1 min-w-0">
                <h2 className="text-xl font-bold leading-tight break-words">{pro.name}</h2>
                <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground flex-wrap">
                  <span className="inline-flex items-center gap-1">
                    {cat?.icon} {cat?.name}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3 h-3" /> {pro.city}
                  </span>
                  <span className="inline-flex items-center gap-1 text-success font-semibold">
                    <ShieldCheck className="w-3 h-3" />{pro.account_suspended ? "Account suspended" : pro.verification_status === "rejected" ? "Verification rejected" : pro.verification_status && pro.verification_status !== "approved" ? "Verification pending" : "Verified pro"}
                  </span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-0 mt-6 divide-x divide-border">
              <div className="border-y border-border py-4 text-center">
                <div className="flex items-center justify-center gap-1">
                  <Star className="w-3.5 h-3.5 fill-warning text-warning-foreground" />
                  <span className="font-bold">
                    {pro.rating > 0 ? pro.rating.toFixed(1) : "New"}
                  </span>
                </div>
                <p className="text-[10px] text-muted-foreground mt-0.5">
                  {pro.reviews_count} review{pro.reviews_count === 1 ? "" : "s"}
                </p>
              </div>
              <div className="border-y border-border py-4 text-center">
                <p className="font-bold">{pro.experience}+ yrs</p>
                <p className="text-[10px] text-muted-foreground mt-0.5">Experience</p>
              </div>
              <div className="border-y border-border py-4 text-center">
                <p className="font-bold">₹{pro.rate}</p>
                <p className="text-[10px] text-muted-foreground mt-0.5">Per hour</p>
              </div>
            </div>

            <p className="mt-4 flex items-center gap-2 border-y border-border py-3 text-xs text-muted-foreground">
              <ShieldCheck className="h-4 w-4 shrink-0 text-primary" /> Keep service history, eligible rewards, and booking support together when you book through ProService.
            </p>

            {pro.bio && (
              <p className="text-sm text-foreground/85 leading-relaxed mt-5">{pro.bio}</p>
            )}

            {pro.skills.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-4">
                {pro.skills.map((s) => (
                  <span
                    key={s}
                    className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-secondary border border-border"
                  >
                    {s}
                  </span>
                ))}
              </div>
            )}

            <div className="mt-7">
              <h3 className="text-sm font-bold uppercase tracking-normal text-muted-foreground mb-3">
                Customer reviews
              </h3>
              <ReviewsList professionalId={pro.id} />
            </div>

            <div className="h-24" />
          </div>

          <div className="sticky bottom-0 left-0 right-0 grid grid-cols-[auto_minmax(0,1fr)] gap-2 border-t border-border bg-card/95 p-4 backdrop-blur-xl sm:flex">
            {onToggleFavorite && <Button variant="outline" size="icon" className="h-12 w-12 shrink-0" aria-label={isFavorite ? `Remove ${pro.name} from Favorites` : `Save ${pro.name} to Favorites`} aria-pressed={isFavorite} disabled={favoriteBusy} onClick={onToggleFavorite}><Heart className={isFavorite ? "fill-destructive text-destructive" : ""} /></Button>}
            <div className="grid min-w-0 grid-cols-2 gap-2 sm:flex sm:flex-1">
              {onChat && <Button variant="outline" onClick={() => { onOpenChange(false); onChat(pro); }} className="h-12 min-w-0 px-2 text-xs sm:flex-1"><MessageCircle className="h-4 w-4" />Chat</Button>}
              {canQuickBook && onQuickBook && <Button variant="outline" onClick={() => { onOpenChange(false); onQuickBook(pro); }} className="h-12 min-w-0 px-2 text-xs sm:flex-1"><Zap className="h-4 w-4" />Quick request</Button>}
              <Button
                onClick={() => { onOpenChange(false); onBook(pro); }}
                disabled={!canBook}
                className="h-12 min-w-0 px-2 text-xs sm:flex-1"
              >
                <Calendar className="h-4 w-4" />
                {canBook ? "Book" : "Unavailable"}
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
