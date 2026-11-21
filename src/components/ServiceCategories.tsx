import { Link } from "@tanstack/react-router";
import { BrushCleaning, Wrench, Zap, PaintRoller, AirVent, Hammer, Scissors, Bug, ArrowUpRight } from "lucide-react";
import { CATEGORIES } from "@/lib/types";

const icons = { cleaning: BrushCleaning, plumbing: Wrench, electrical: Zap, painting: PaintRoller, "ac-repair": AirVent, carpentry: Hammer, salon: Scissors, pest: Bug };

export function ServiceCategories() {
  return (
    <section className="page-container py-7" aria-label="Service categories">
      <div className="grid gap-5 lg:grid-cols-[170px_minmax(0,1fr)] lg:items-center">
        <div className="min-w-0 lg:border-r lg:border-border lg:pr-5">
          <h2 className="text-xl font-bold leading-tight">Popular<br className="hidden lg:block" /> categories</h2>
          <p className="mt-2 text-xs text-muted-foreground">The right service for your home.</p>
        </div>
        <div className="grid grid-cols-4 gap-2 md:grid-cols-8 md:gap-3">
          {CATEGORIES.map((category) => {
            const Icon = icons[category.id];
            return <Link key={category.id} to="/services" search={{ cat: category.id }} className="group relative flex min-w-0 flex-col items-center justify-center gap-3 rounded-lg bg-sage px-2 py-4 text-center transition-colors hover:bg-secondary">
              <Icon className="h-7 w-7 shrink-0 text-primary" strokeWidth={1.5} />
              <span className="text-[11px] font-semibold leading-snug sm:text-xs">{category.name}</span>
              <ArrowUpRight className="absolute right-2 top-2 h-3 w-3 text-primary opacity-0 group-hover:opacity-100" />
            </Link>;
          })}
        </div>
      </div>
    </section>
  );
}