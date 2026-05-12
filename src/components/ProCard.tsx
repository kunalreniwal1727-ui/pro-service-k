import { type Professional, CATEGORIES } from "@/lib/store";
import { Star, MapPin, Heart } from "lucide-react";
import { Button } from "@/components/ui/button";

export function ProCard({
  pro,
  onBook,
  isFav,
  onToggleFav,
}: {
  pro: Professional;
  onBook: () => void;
  isFav: boolean;
  onToggleFav: () => void;
}) {
  const cat = CATEGORIES.find((c) => c.id === pro.category);
  return (
    <div className="group rounded-3xl bg-card border border-border shadow-soft hover-lift overflow-hidden flex flex-col">
      <div className="relative aspect-[4/3] overflow-hidden bg-secondary">
        <img
          src={pro.photo}
          alt={pro.name}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
        />
        <button
          onClick={onToggleFav}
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
            <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" /> Available now
          </span>
        )}
      </div>
      <div className="p-4 flex-1 flex flex-col">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="font-semibold leading-tight">{pro.name}</h3>
            <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
              <MapPin className="w-3 h-3" /> {pro.city} · {pro.experience}+ yrs
            </p>
          </div>
          <div className="flex items-center gap-0.5 text-sm">
            <Star className="w-3.5 h-3.5 fill-warning text-warning" />
            <span className="font-semibold">{pro.rating}</span>
            <span className="text-muted-foreground text-xs">({pro.reviews})</span>
          </div>
        </div>
        <p className="text-xs text-muted-foreground mt-2 line-clamp-2">{pro.bio}</p>
        <div className="mt-auto pt-4 flex items-end justify-between">
          <div>
            <p className="text-[11px] text-muted-foreground">Starts at</p>
            <p className="text-lg font-bold">
              ₹{pro.rate}
              <span className="text-xs text-muted-foreground font-normal">/hr</span>
            </p>
          </div>
          <Button
            onClick={onBook}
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
