import { Link, useLocation } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/lib/auth";
import { useNotificationsQuery } from "@/lib/queries";
import { supabase } from "@/integrations/supabase/client";
import { AuthModal } from "./AuthModal";
import { Brand } from "./Brand";
import { Button } from "@/components/ui/button";
import { Search, UserRound, LogOut, LayoutDashboard, ShieldCheck, Clock, Bell, ArrowRight, Menu } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";

export function Navbar() {
  const { user, profile, signOut, proStatus } = useAuth();
  const queryClient = useQueryClient();
  const { data: notifications = [] } = useNotificationsQuery(user?.id);
  const [authOpen, setAuthOpen] = useState(false);
  const location = useLocation();
  const displayName = profile?.name || user?.email?.split("@")[0] || "Account";
  useEffect(() => {
    if (!user?.id) return;
    const channel = supabase
      .channel(`navbar-notifications-${user.id}`)
      .on("postgres_changes", {
        event: "INSERT",
        schema: "public",
        table: "notifications",
        filter: `user_id=eq.${user.id}`,
      }, () => {
        void queryClient.invalidateQueries({ queryKey: ["notifications", user.id] });
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [user?.id, queryClient]);
  const links = [
    { to: "/", label: "Home" },
    { to: "/services", label: "Find Services" },
    ...(proStatus === "none" || proStatus === "rejected" ? [{ to: "/become-pro", label: proStatus === "rejected" ? "Reapply as Pro" : "Become a Pro" }] : []),
    { to: "/about", label: "About" },
    { to: "/contact", label: "Contact" },
  ];
  return <>
    <header className="fixed inset-x-0 top-0 z-40 border-b border-border bg-surface/95 backdrop-blur">
      <div className="page-container grid h-[76px] grid-cols-[minmax(0,1fr)_auto] items-center gap-3 lg:grid-cols-[auto_minmax(0,1fr)_auto]">
        <Link to="/" aria-label="ProService home"><Brand /></Link>
        <nav className="hidden h-full items-center justify-center gap-6 lg:flex" aria-label="Main navigation">
          {links.map((link) => <Link key={link.to} to={link.to} className={`flex h-full items-center border-b-2 text-xs font-semibold transition-colors ${location.pathname === link.to ? "border-primary text-primary" : "border-transparent text-foreground hover:text-primary"}`}>{link.label}</Link>)}
        </nav>
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-3">
          <Button asChild variant="ghost" size="icon" className="hidden rounded-full sm:inline-flex" title="Search services"><Link to="/services" aria-label="Search services"><Search /></Link></Button>
          {user && <DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="relative rounded-full" aria-label="Notifications" title="Notifications"><Bell />{notifications.some((n) => !n.read) && <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-destructive" />}</Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-72"><p className="px-3 py-2 font-semibold">Notifications</p><DropdownMenuSeparator />{notifications.length ? notifications.slice(0, 4).map((n) => <DropdownMenuItem key={n.id} asChild><Link to="/dashboard" className="block"><p className="text-xs font-semibold">{n.title}</p>{n.body && <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{n.body}</p>}</Link></DropdownMenuItem>) : <p className="p-4 text-xs text-muted-foreground">No notifications yet.</p>}<DropdownMenuSeparator /><DropdownMenuItem asChild><Link to="/dashboard">View dashboard <ArrowRight className="ml-auto h-4 w-4" /></Link></DropdownMenuItem></DropdownMenuContent></DropdownMenu>}
          {user ? <DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" className="h-10 gap-2 rounded-full p-1" aria-label="Account menu">{profile?.avatar_url ? <img src={profile.avatar_url} alt={displayName} className="h-8 w-8 rounded-full object-cover" /> : <span className="grid h-8 w-8 place-items-center rounded-full bg-sage font-bold text-primary">{displayName.charAt(0).toUpperCase()}</span>}</Button></DropdownMenuTrigger><DropdownMenuContent align="end" className="w-56"><div className="min-w-0 px-3 py-2"><p className="truncate text-sm font-semibold">{displayName}</p><p className="truncate text-xs text-muted-foreground">{user.email}</p>{proStatus === "approved" && <p className="mt-2 flex items-center gap-1 text-xs text-primary"><ShieldCheck className="h-3 w-3" /> Verified Pro</p>}{(proStatus === "pending" || proStatus === "resubmit") && <p className="mt-2 flex items-center gap-1 text-xs text-warning-foreground"><Clock className="h-3 w-3" /> Verification pending</p>}</div><DropdownMenuSeparator /><DropdownMenuItem asChild><Link to="/dashboard"><LayoutDashboard className="mr-2 h-4 w-4" /> My dashboard</Link></DropdownMenuItem><DropdownMenuItem onClick={signOut} className="text-destructive"><LogOut className="mr-2 h-4 w-4" /> Sign out</DropdownMenuItem></DropdownMenuContent></DropdownMenu> : <Button onClick={() => setAuthOpen(true)} className="h-10 px-3 sm:px-5"><UserRound /> Sign in</Button>}
          {user && <Button asChild variant="outline" className="hidden h-10 border-primary text-primary sm:inline-flex"><Link to="/dashboard">Dashboard <ArrowRight /></Link></Button>}
          <DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open navigation"><Menu /></Button></DropdownMenuTrigger><DropdownMenuContent align="end" className="w-52">{links.map((link) => <DropdownMenuItem key={link.to} asChild><Link to={link.to}>{link.label}</Link></DropdownMenuItem>)}</DropdownMenuContent></DropdownMenu>
        </div>
      </div>
    </header>
    <AuthModal open={authOpen} onOpenChange={setAuthOpen} />
  </>;
}
