import { Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Brand } from "./Brand";

export function Footer() {
  return <footer className="mobile-nav-clearance mt-12 border-t border-border bg-surface">
    <div className="page-container grid gap-10 py-12 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr]">
      <div><Link to="/"><Brand /></Link><p className="mt-4 max-w-xs text-sm leading-relaxed text-muted-foreground">A little less to do.<br />A little more time for home.</p><Button asChild variant="link" className="mt-4 px-0"><Link to="/services">Find your professional <ArrowUpRight /></Link></Button></div>
      <div><h3 className="mb-4 text-sm font-bold">ProService</h3><ul className="space-y-3 text-sm text-muted-foreground"><li><Link to="/about">About us</Link></li><li><Link to="/become-pro">Become a Pro</Link></li><li><Link to="/contact">Contact</Link></li></ul></div>
      <div><h3 className="mb-4 text-sm font-bold">Home services</h3><ul className="space-y-3 text-sm text-muted-foreground">{["cleaning", "plumbing", "electrical", "ac-repair"].map((cat) => <li key={cat}><Link to="/services" search={{ cat }} className="capitalize">{cat.replace("-", " ")}</Link></li>)}</ul></div>
      <div><h3 className="mb-4 text-sm font-bold">Support</h3><ul className="space-y-3 text-sm text-muted-foreground"><li><Link to="/help">Help center</Link></li><li><Link to="/trust">Trust & safety</Link></li><li><Link to="/refunds">Payment questions</Link></li><li><Link to="/dashboard">My bookings</Link></li></ul></div>
    </div>
    <div className="border-t border-border"><div className="page-container flex items-center justify-center gap-3 py-5 text-xs text-muted-foreground sm:justify-start"><p>© {new Date().getFullYear()} ProService</p></div></div>
  </footer>;
}
