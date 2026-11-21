import { Link, useNavigate } from "@tanstack/react-router";
import { Shield, ArrowUpRight } from "lucide-react";
import { useState } from "react";
import { AuthModal } from "@/components/AuthModal";
import { Button } from "@/components/ui/button";
import { Brand } from "./Brand";
import { useAuth } from "@/lib/auth";

export function Footer() {
  const [authOpen, setAuthOpen] = useState(false);
  const { isAdmin, session } = useAuth();
  const navigate = useNavigate();
  const handleAdminClick = () => {
    if (session && isAdmin) navigate({ to: "/admin" });
    else if (session) navigate({ to: "/admin-setup" });
    else setAuthOpen(true);
  };
  return <footer className="mt-12 border-t border-border bg-surface pb-20 md:pb-0">
    <div className="page-container grid gap-10 py-12 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr]">
      <div><Link to="/"><Brand /></Link><p className="mt-4 max-w-xs text-sm leading-relaxed text-muted-foreground">A little less to do.<br />A little more time for home.</p><Button asChild variant="link" className="mt-4 px-0"><Link to="/services">Find your professional <ArrowUpRight /></Link></Button></div>
      <div><h3 className="mb-4 text-sm font-bold">ProService</h3><ul className="space-y-3 text-sm text-muted-foreground"><li><Link to="/about">About us</Link></li><li><Link to="/become-pro">Become a Pro</Link></li><li><Link to="/contact">Contact</Link></li></ul></div>
      <div><h3 className="mb-4 text-sm font-bold">Home services</h3><ul className="space-y-3 text-sm text-muted-foreground">{["cleaning", "plumbing", "electrical", "ac-repair"].map((cat) => <li key={cat}><Link to="/services" search={{ cat }} className="capitalize">{cat.replace("-", " ")}</Link></li>)}</ul></div>
      <div><h3 className="mb-4 text-sm font-bold">Support</h3><ul className="space-y-3 text-sm text-muted-foreground"><li><Link to="/help">Help center</Link></li><li><Link to="/trust">Trust & safety</Link></li><li><Link to="/refunds">Payment questions</Link></li><li><Link to="/dashboard">My bookings</Link></li></ul></div>
    </div>
    <div className="border-t border-border"><div className="page-container flex items-center justify-between gap-3 py-5 text-xs text-muted-foreground"><p>© {new Date().getFullYear()} ProService</p><Button variant="ghost" onClick={handleAdminClick} className="h-8 px-2 text-xs text-muted-foreground" aria-label="Admin access"><Shield className="h-3 w-3" /> Admin</Button></div></div>
    <AuthModal open={authOpen} onOpenChange={setAuthOpen} adminOnly onSuccess={() => setTimeout(() => navigate({ to: "/admin" }), 250)} />
  </footer>;
}
