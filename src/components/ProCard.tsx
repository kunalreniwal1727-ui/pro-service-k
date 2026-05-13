import { CATEGORIES, type Professional } from "@/lib/types";
import { Star, MapPin, Heart, User as UserIcon } from "lucide-react";
import { Button } from "@/components/ui/button";

export function ProCard({
  pro,
  onBook,
  onView,
  isFav,
  onToggleFav,
}: {
  pro: Professional;
  onBook: () => void;
  onView?: () => void;
  isFav: boolean;
  onToggleFav: () => void;
}) {
  const cat = CATEGORIES.find((c) => c.id === pro.category);
  return (
    <div
      onClick={onView}
      className="group rounded-3xl bg-card border border-border shadow-soft hover-lift overflow-hidden flex flex-col cursor-pointer"
    >
      <div className="relative aspect-[4/3] overflow-hidden bg-secondary">
        {pro.photo_url ? (
          <img
            src={pro.photo_url}
            alt={pro.name}
            loading="lazy"
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
          />
        ) : (
          <div className="w-full h-full grid place-items-center bg-gradient-soft">
            <div className="w-20 h-20 rounded-full bg-gradient-primary text-primary-foreground grid place-items-center text-3xl font-bold shadow-glow">
              {pro.name.charAt(0).toUpperCase()}
            </div>
          </div>
        )}
        <button
          onClick={(e) => { e.stopPropagation(); onToggleFav(); }}
          className="absolute top-3 right-3 w-9 h-9 grid place-items-center bg-white/90 backdrop-blur rounded-full shadow-soft hover:scale-110 transition"
          aria-label="Favorite"
        >
          <Heart className={`w-4 h-4 ${isFav ? "fill-destructive text-destructive" : "text-foreground"}`} />
        </button>
        <span className="absolute top-3 left-3 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-white/90 backdrop-blur shadow-soft">
          {cat?.icon} {cat?.name}
        </span>
        {pro.available && (
          <span className="absolute bottom-3 left-3 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-success text-success-foreground shadow-soft flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" /> Available
          </span>
        )}
      </div>
      <div className="p-4 flex-1 flex flex-col">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="font-semibold leading-tight truncate">{pro.name}</h3>
            <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
              <MapPin className="w-3 h-3" /> {pro.city} · {pro.experience}+ yrs
            </p>
          </div>
          <div className="flex items-center gap-0.5 text-sm shrink-0">
            <Star className="w-3.5 h-3.5 fill-warning text-warning" />
            <span className="font-semibold">{pro.rating > 0 ? pro.rating.toFixed(1) : "New"}</span>
            {pro.reviews_count > 0 && (
              <span className="text-muted-foreground text-xs">({pro.reviews_count})</span>
            )}
          </div>
        </div>
        <p className="text-xs text-muted-foreground mt-2 line-clamp-2 min-h-[2rem]">{pro.bio}</p>
        <div className="mt-auto pt-4 flex items-end justify-between">
          <div>
            <p className="text-[11px] text-muted-foreground">Starts at</p>
            <p className="text-lg font-bold">
              ₹{pro.rate}
              <span className="text-xs text-muted-foreground font-normal">/hr</span>
            </p>
          </div>
          <Button
            onClick={(e) => { e.stopPropagation(); onBook(); }}
            disabled={!pro.available}
            className="rounded-xl bg-foreground text-background hover:bg-foreground/90 h-9 px-4"
          >
            Book Now
          </Button>
        </div>
      </div>
    </div>
  );
}

export function ProCardSkeleton() {
  return (
    <div className="rounded-3xl bg-card border border-border shadow-soft overflow-hidden">
      <div className="aspect-[4/3] bg-muted animate-pulse" />
      <div className="p-4 space-y-3">
        <div className="h-4 w-2/3 bg-muted rounded animate-pulse" />
        <div className="h-3 w-1/2 bg-muted rounded animate-pulse" />
        <div className="h-3 w-full bg-muted rounded animate-pulse" />
        <div className="h-9 w-24 bg-muted rounded-xl animate-pulse mt-4" />
      </div>
    </div>
  );
}

export function EmptyPros({ icon = <UserIcon className="w-8 h-8" /> }: { icon?: React.ReactNode }) {
  return (
    <div className="col-span-full rounded-3xl border border-dashed border-border bg-card/60 p-12 text-center">
      <div className="mx-auto w-16 h-16 grid place-items-center rounded-2xl bg-gradient-soft text-primary mb-4">
        {icon}
      </div>
      <h3 className="text-lg font-bold">No professionals available yet</h3>
      <p className="mt-2 text-sm text-muted-foreground max-w-sm mx-auto">
        Be the first to join ProService and start receiving bookings from customers in your area.
      </p>
    </div>
  );
}
