import { createFileRoute } from "@tanstack/react-router";
import { useAuth } from "@/lib/auth";
import { ShieldCheck } from "lucide-react";

export const Route = createFileRoute("/admin/settings")({
  component: SettingsPage,
});

function SettingsPage() {
  const { profile, user } = useAuth();
  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Platform settings</h1>
        <p className="text-sm text-white/50 mt-1">Owner account and security session.</p>
      </div>

      <div className="rounded-2xl border border-white/[0.06] bg-[#101019] p-6 space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-500 grid place-items-center text-lg font-bold">
            {(profile?.name ?? "A").charAt(0).toUpperCase()}
          </div>
          <div>
            <p className="font-semibold">{profile?.name ?? "Admin"}</p>
            <p className="text-xs text-white/50">{user?.email}</p>
          </div>
          <span className="ml-auto inline-flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-violet-200 bg-violet-500/15 border border-violet-500/20 px-2 py-1 rounded-md">
            <ShieldCheck className="w-3 h-3" />
            Platform Owner
          </span>
        </div>

        <div className="text-xs text-white/50 leading-relaxed border-t border-white/[0.06] pt-4">
          Admin access is bound to your verified account and database role. To rotate access,
          change your password from your account settings or update the role assignment in the
          backend.
        </div>
      </div>
    </div>
  );
}
