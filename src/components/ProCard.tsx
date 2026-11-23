import type { ReactNode } from "react";
import { CATEGORIES, type ProfessionalSummary } from "@/lib/types";
import { Star, MapPin, Heart, UserRound, BadgeCheck, BriefcaseBusiness } from "lucide-react";
import { Button } from "@/components/ui/button";

export function ProCard({ pro, onBook, onView, isFav, isFavBusy = false, onToggleFav }: { pro: ProfessionalSummary; onBook: () => void; onView?: () => void; isFav: boolean; isFavBusy?: boolean; onToggleFav: () => void }) {
  const category = CATEGORIES.find((c) => c.id === pro.category);
  const verified = (!pro.verification_status || pro.verification_status === "approved") && !pro.account_suspended;
  const bookable = pro.available && verified;
  return <article className="group flex min-w-0 flex-col rounded-lg border border-border bg-card p-4 shadow-soft transition-shadow hover:shadow-card">
    <div className="grid grid-cols-[72px_minmax(0,1fr)_24px] gap-3">
      <Button variant="ghost" onClick={onView} className="h-[84px] w-[72px] overflow-hidden rounded-lg bg-sage p-0" aria-label={`View ${pro.name}`}>
        {pro.photo_url ? <img src={pro.photo_url} alt={pro.name} loading="lazy" className="h-full w-full object-cover" /> : <span className="grid h-full w-full place-items-center text-2xl font-bold text-primary">{pro.name.charAt(0).toUpperCase()}</span>}
      </Button>
      <div className="min-w-0 pt-1"><Button variant="link" onClick={onView} className="h-auto max-w-full justify-start gap-1 p-0 text-left text-xs font-bold text-foreground"><span className="truncate">{pro.name}</span>{verified && <BadgeCheck className="h-3.5 w-3.5 shrink-0 text-primary" />}</Button><p className="mt-1 truncate text-[11px] text-muted-foreground">{category?.name ?? pro.category}</p><div className="mt-2 flex items-center gap-1 text-[11px]"><Star className="h-3 w-3 shrink-0 fill-warning text-warning" /><span className="font-semibold">{pro.rating > 0 ? pro.rating.toFixed(1) : "New"}</span><span className="truncate text-muted-foreground">({pro.reviews_count} reviews)</span></div></div>
      <Button variant="ghost" size="icon" className="h-8 w-8 p-0 text-muted-foreground transition-transform active:scale-95" aria-label={isFav ? `Remove ${pro.name} from Favorites` : `Save ${pro.name} to Favorites`} aria-pressed={isFav} disabled={isFavBusy} onClick={onToggleFav}><Heart className={isFav ? "fill-destructive text-destructive" : ""} /></Button>
    </div>
    <div className="mt-3 grid gap-1.5 text-[11px] text-muted-foreground"><span className="flex items-center gap-1.5"><BriefcaseBusiness className="h-3 w-3 shrink-0" />{pro.experience}+ years experience</span><span className="flex min-w-0 items-center gap-1.5"><MapPin className="h-3 w-3 shrink-0" /><span className="truncate">{pro.city || "Location not added"}</span></span></div>
    <div className="mt-4 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border-t border-border pt-3"><p className="min-w-0 text-lg font-bold">₹{pro.rate}<span className="text-xs font-normal text-muted-foreground">/hr</span></p><Button onClick={onBook} disabled={!bookable} className="h-8 px-3 text-xs">{bookable ? "Book Now" : "Unavailable"}</Button></div>
  </article>;
}
export function ProCardSkeleton() { return <div className="h-52 animate-pulse rounded-lg border border-border bg-card p-4"><div className="flex gap-3"><div className="h-20 w-16 rounded-lg bg-muted" /><div className="flex-1 space-y-2 pt-2"><div className="h-3 w-3/4 rounded bg-muted" /><div className="h-3 w-1/2 rounded bg-muted" /></div></div><div className="mt-4 h-3 w-3/4 rounded bg-muted" /><div className="mt-6 h-8 rounded bg-muted" /></div>; }
export function EmptyPros({ icon = <UserRound className="h-7 w-7" /> }: { icon?: ReactNode }) { return <div className="col-span-full flex flex-col items-center border-y border-border py-12 text-center"><div className="mb-4 grid h-14 w-14 place-items-center rounded-full bg-sage text-primary">{icon}</div><h3 className="text-lg font-bold">No professionals available yet</h3><p className="mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">Professional profiles appear here once they’re registered and approved.</p></div>; }
