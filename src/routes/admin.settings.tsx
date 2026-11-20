import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { useServerFn } from "@tanstack/react-start";
import { adminCleanPlatformData } from "@/lib/admin.functions";
import { ShieldCheck, AlertTriangle, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/admin/settings")({
  component: SettingsPage,
  head: () => ({
    meta: [
      { title: "Platform Settings | ProService Admin" },
      { name: "description", content: "Manage owner-account settings and platform data controls for ProService." },
      { property: "og:title", content: "Platform Settings | ProService Admin" },
      { property: "og:description", content: "Manage owner-account settings and platform data controls for ProService." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

type CleanFlags = {
  delete_users: boolean;
  delete_professionals: boolean;
  delete_bookings: boolean;
  delete_reviews: boolean;
  delete_disputes: boolean;
  delete_messages: boolean;
};

const FLAG_LABELS: { key: keyof CleanFlags; label: string; desc: string }[] = [
  { key: "delete_users", label: "All users", desc: "Customer accounts (admins are protected)" },
  { key: "delete_professionals", label: "All professionals", desc: "Pro profiles & service packages" },
  { key: "delete_bookings", label: "All bookings", desc: "Bookings and OTP records" },
  { key: "delete_reviews", label: "All reviews", desc: "Customer ratings and feedback" },
  { key: "delete_disputes", label: "All reports", desc: "Disputes and timelines" },
  { key: "delete_messages", label: "All chats", desc: "Booking conversations" },
];

function SettingsPage() {
  const { profile, user } = useAuth();
  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Platform settings</h1>
        <p className="text-sm text-white/50 mt-1">Owner account, security session, and data cleanup.</p>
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

      <CleanDataPanel />
    </div>
  );
}

function CleanDataPanel() {
  const cleanFn = useServerFn(adminCleanPlatformData);
  const [flags, setFlags] = useState<CleanFlags>({
    delete_users: false,
    delete_professionals: false,
    delete_bookings: true,
    delete_reviews: true,
    delete_disputes: true,
    delete_messages: true,
  });
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [running, setRunning] = useState(false);

  const anySelected = Object.values(flags).some(Boolean);

  const onConfirmed = async () => {
    setRunning(true);
    try {
      await cleanFn({ data: flags });
      toast.success("Platform data cleaned successfully");
      setConfirmOpen(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Clean failed");
    } finally {
      setRunning(false);
    }
  };

  return (
    <>
      <div className="rounded-2xl border border-red-500/20 bg-gradient-to-br from-red-500/[0.06] to-[#101019] p-6 space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-red-500/15 text-red-300 grid place-items-center">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="flex-1">
            <h2 className="font-semibold text-white">Clean Platform Data</h2>
            <p className="text-xs text-white/50 mt-0.5">
              Remove testing & demo data before launch. Super-admin accounts and platform settings are always preserved.
            </p>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-2">
          {FLAG_LABELS.map(({ key, label, desc }) => (
            <label
              key={key}
              className={`flex items-start gap-3 rounded-xl border p-3 cursor-pointer transition ${
                flags[key]
                  ? "border-red-500/40 bg-red-500/10"
                  : "border-white/[0.06] bg-white/[0.02] hover:bg-white/[0.04]"
              }`}
            >
              <input
                type="checkbox"
                checked={flags[key]}
                onChange={(e) => setFlags({ ...flags, [key]: e.target.checked })}
                className="mt-1 accent-red-500"
              />
              <div className="min-w-0">
                <p className="text-sm font-medium text-white">{label}</p>
                <p className="text-[11px] text-white/50">{desc}</p>
              </div>
            </label>
          ))}
        </div>

        <button
          onClick={() => setConfirmOpen(true)}
          disabled={!anySelected}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 h-10 px-5 rounded-xl bg-red-500 hover:bg-red-600 disabled:bg-red-500/30 disabled:cursor-not-allowed text-sm font-semibold text-white transition"
        >
          <Trash2 className="w-4 h-4" />
          Delete selected data
        </button>
      </div>

      {confirmOpen && (
        <ConfirmDeleteModal
          onCancel={() => !running && setConfirmOpen(false)}
          onConfirm={onConfirmed}
          running={running}
        />
      )}
    </>
  );
}

function ConfirmDeleteModal({
  onCancel,
  onConfirm,
  running,
}: {
  onCancel: () => void;
  onConfirm: () => void;
  running: boolean;
}) {
  const [secondsLeft, setSecondsLeft] = useState(10);
  useEffect(() => {
    const t = setInterval(() => setSecondsLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, []);
  const armed = secondsLeft === 0;

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 backdrop-blur-sm p-4">
      <div className="max-w-md w-full rounded-2xl border border-red-500/30 bg-[#101019] p-6 shadow-2xl">
        <div className="w-12 h-12 rounded-xl bg-red-500/15 text-red-300 grid place-items-center mb-4">
          <AlertTriangle className="w-6 h-6" />
        </div>
        <h3 className="text-lg font-bold text-white">Permanently delete platform data?</h3>
        <p className="text-sm text-white/60 mt-2 leading-relaxed">
          This action will permanently delete the selected platform data. This cannot be undone.
          Super-admin accounts and platform settings will be preserved.
        </p>
        <div className="mt-5 flex flex-col-reverse sm:flex-row gap-2 sm:justify-end">
          <button
            onClick={onCancel}
            disabled={running}
            className="h-10 px-4 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 text-sm text-white disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            disabled={!armed || running}
            className="h-10 px-5 rounded-xl bg-red-500 hover:bg-red-600 disabled:bg-red-500/30 disabled:cursor-not-allowed text-sm font-semibold text-white inline-flex items-center justify-center gap-2"
          >
            {running ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" /> Deleting…
              </>
            ) : armed ? (
              <>
                <Trash2 className="w-4 h-4" /> Confirm deletion
              </>
            ) : (
              <>Confirm in {secondsLeft}s</>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
