import { Link, useLocation } from "@tanstack/react-router";
import { useState } from "react";
import { useAuth } from "@/lib/auth";
import { AuthModal } from "./AuthModal";
import { Button } from "@/components/ui/button";
import { Search, User as UserIcon, LogOut, LayoutDashboard, Sparkles, Wallet, Settings, ShieldCheck, Clock, AlertCircle } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";

export function Navbar() {
  const { user, profile, signOut, proStatus } = useAuth();
  const [authOpen, setAuthOpen] = useState(false);
  const loc = useLocation();
  const displayName = profile?.name || user?.email?.split("@")[0] || "";

  const links: { to: string; label: string }[] = [
    { to: "/services", label: "Find Services" },
    ...(proStatus === "none" || proStatus === "rejected"
      ? [{ to: "/become-pro", label: proStatus === "rejected" ? "Reapply as Pro" : "Become a Pro" }]
      : []),
    { to: "/dashboard", label: "Dashboard" },
  ];

  return (
    <>
      <header className="fixed top-0 inset-x-0 z-50 px-3 sm:px-6 pt-3 sm:pt-4">
        <div className="glass mx-auto max-w-6xl rounded-2xl border border-border/60 shadow-soft flex items-center justify-between px-4 sm:px-6 h-14">
          <Link to="/" className="flex items-center gap-2 font-bold text-lg">
            <span className="grid place-items-center w-8 h-8 rounded-xl bg-gradient-primary text-primary-foreground shadow-glow">
              <Sparkles className="w-4 h-4" />
            </span>
            <span className="tracking-tight">ProService</span>
          </Link>

          <nav className="hidden md:flex items-center gap-1">
            {links.map((l) => {
              const active = loc.pathname === l.to;
              return (
                <Link
                  key={l.to}
                  to={l.to}
                  className={`px-3.5 py-2 rounded-xl text-sm font-medium transition-colors ${
                    active
                      ? "bg-secondary text-foreground"
                      : "text-muted-foreground hover:text-foreground hover:bg-secondary/60"
                  }`}
                >
                  {l.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <Link
              to="/services"
              className="hidden sm:grid place-items-center w-9 h-9 rounded-xl hover:bg-secondary text-muted-foreground"
              aria-label="Search"
            >
              <Search className="w-4 h-4" />
            </Link>
            {user && proStatus === "approved" && (
              <span className="hidden sm:inline-flex items-center gap-1 h-7 px-2.5 rounded-full bg-success/10 text-success text-[11px] font-semibold">
                <ShieldCheck className="w-3 h-3" /> Verified Pro
              </span>
            )}
            {user && (proStatus === "pending" || proStatus === "resubmit") && (
              <span className="hidden sm:inline-flex items-center gap-1 h-7 px-2.5 rounded-full bg-warning/15 text-warning text-[11px] font-semibold">
                <Clock className="w-3 h-3" /> Verification Pending
              </span>
            )}
            {user && proStatus === "rejected" && (
              <span className="hidden sm:inline-flex items-center gap-1 h-7 px-2.5 rounded-full bg-destructive/10 text-destructive text-[11px] font-semibold">
                <AlertCircle className="w-3 h-3" /> Application Rejected
              </span>
            )}
            {user ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button className="flex items-center gap-2 pl-1 pr-3 h-9 rounded-full bg-secondary hover:bg-secondary/70 transition">
                    {profile?.avatar_url ? (
                      <img src={profile.avatar_url} className="w-7 h-7 rounded-full object-cover" />
                    ) : (
                      <span className="grid place-items-center w-7 h-7 rounded-full bg-gradient-primary text-primary-foreground text-xs font-semibold">
                        {displayName.charAt(0).toUpperCase()}
                      </span>
                    )}
                    <span className="hidden sm:block text-sm font-medium max-w-[100px] truncate">
                      {displayName}
                    </span>
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-60 rounded-xl">
                  <div className="px-3 py-2">
                    <p className="text-sm font-semibold truncate">{displayName}</p>
                    <p className="text-xs text-muted-foreground truncate">{user.email}</p>
                  </div>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem asChild>
                    <Link to="/dashboard" className="cursor-pointer">
                      <LayoutDashboard className="w-4 h-4 mr-2" /> My Dashboard
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link to="/dashboard" className="cursor-pointer">
                      <Wallet className="w-4 h-4 mr-2" /> Wallet
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link to="/dashboard" className="cursor-pointer">
                      <Settings className="w-4 h-4 mr-2" /> Settings
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={signOut} className="cursor-pointer text-destructive focus:text-destructive">
                    <LogOut className="w-4 h-4 mr-2" /> Sign out
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <Button
                onClick={() => setAuthOpen(true)}
                className="rounded-xl bg-gradient-primary text-primary-foreground shadow-soft hover:opacity-95 hover:shadow-float transition-all h-9 px-4"
              >
                <UserIcon className="w-4 h-4" /> Sign in
              </Button>
            )}
          </div>
        </div>
      </header>
      <AuthModal open={authOpen} onOpenChange={setAuthOpen} />
    </>
  );
}
