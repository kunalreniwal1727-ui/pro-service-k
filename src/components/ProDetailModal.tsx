import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { CATEGORIES, type Professional } from "@/lib/types";
import { ReviewsList } from "./ReviewsList";
import { MapPin, Star, ShieldCheck, Phone, Calendar } from "lucide-react";

export function ProDetailModal({
  pro,
  open,
  onOpenChange,
  onBook,
}: {
  pro: Professional | null;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onBook: (pro: Professional) => void;
}) {
  if (!pro) return null;
  const cat = CATEGORIES.find((c) => c.id === pro.category);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl max-h-[90vh] p-0 overflow-hidden rounded-3xl">
        <div className="overflow-y-auto max-h-[90vh]">
          <div className="relative h-44 bg-gradient-primary">
            {pro.photo_url && (
              <img
                src={pro.photo_url}
                alt=""
                className="absolute inset-0 w-full h-full object-cover opacity-40"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-card via-card/40 to-transparent" />
          </div>

          <div className="px-6 -mt-16 relative">
            <div className="flex items-end gap-4">
              {pro.photo_url ? (
                <img
                  src={pro.photo_url}
                  alt={pro.name}
                  className="w-24 h-24 rounded-3xl object-cover border-4 border-card shadow-float"
                />
              ) : (
                <div className="w-24 h-24 rounded-3xl bg-gradient-primary text-primary-foreground grid place-items-center text-3xl font-bold border-4 border-card shadow-float">
                  {pro.name.charAt(0).toUpperCase()}
                </div>
              )}
              <div className="pb-1 flex-1 min-w-0">
                <h2 className="text-2xl font-bold leading-tight truncate">{pro.name}</h2>
                <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground flex-wrap">
                  <span className="inline-flex items-center gap-1">
                    {cat?.icon} {cat?.name}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3 h-3" /> {pro.city}
                  </span>
                  <span className="inline-flex items-center gap-1 text-success font-semibold">
                    <ShieldCheck className="w-3 h-3" /> Verified pro
                  </span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3 mt-5">
              <div className="rounded-2xl border border-border bg-card p-3 text-center">
                <div className="flex items-center justify-center gap-1">
                  <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                  <span className="font-bold">
                    {pro.rating > 0 ? pro.rating.toFixed(1) : "New"}
                  </span>
                </div>
                <p className="text-[10px] text-muted-foreground mt-0.5">
                  {pro.reviews_count} review{pro.reviews_count === 1 ? "" : "s"}
                </p>
              </div>
              <div className="rounded-2xl border border-border bg-card p-3 text-center">
                <p className="font-bold">{pro.experience}+ yrs</p>
                <p className="text-[10px] text-muted-foreground mt-0.5">Experience</p>
              </div>
              <div className="rounded-2xl border border-border bg-card p-3 text-center">
                <p className="font-bold">₹{pro.rate}</p>
                <p className="text-[10px] text-muted-foreground mt-0.5">Per hour</p>
              </div>
            </div>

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
              <h3 className="text-sm font-bold uppercase tracking-wide text-muted-foreground mb-3">
                Customer reviews
              </h3>
              <ReviewsList professionalId={pro.id} />
            </div>

            <div className="h-24" />
          </div>

          <div className="sticky bottom-0 left-0 right-0 bg-card/95 backdrop-blur-xl border-t border-border p-4 flex gap-2">
            {pro.phone && (
              <a
                href={`tel:${pro.phone}`}
                className="h-12 px-4 rounded-xl border border-border grid place-items-center hover:bg-secondary transition"
              >
                <Phone className="w-4 h-4" />
              </a>
            )}
            <Button
              onClick={() => {
                onOpenChange(false);
                onBook(pro);
              }}
              disabled={!pro.available}
              className="flex-1 h-12 rounded-xl bg-gradient-primary text-primary-foreground shadow-soft hover:shadow-float transition-all"
            >
              <Calendar className="w-4 h-4" />
              {pro.available ? "Book this professional" : "Currently unavailable"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
