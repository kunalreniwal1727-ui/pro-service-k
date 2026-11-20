import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { Bell } from "lucide-react";

export const Route = createFileRoute("/admin/notifications")({
  component: NotificationsPage,
  head: () => ({
    meta: [
      { title: "Admin Notifications | ProService" },
      { name: "description", content: "View platform notifications and operational alerts for the ProService owner account." },
      { property: "og:title", content: "Admin Notifications | ProService" },
      { property: "og:description", content: "View platform notifications and operational alerts for the ProService owner account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function NotificationsPage() {
  const { user } = useAuth();
  const qc = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ["admin-notifs", user?.id],
    enabled: !!user?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("notifications")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      return data ?? [];
    },
  });

  const markRead = useMutation({
    mutationFn: async (id: string) => {
      await supabase.from("notifications").update({ read: true }).eq("id", id);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-notifs"] }),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Notifications</h1>
        <p className="text-sm text-white/50 mt-1">Platform alerts addressed to you.</p>
      </div>

      <div className="rounded-2xl border border-white/[0.06] bg-[#101019] divide-y divide-white/[0.04]">
        {isLoading ? (
          <div className="p-12 text-center text-white/40 text-sm">Loading…</div>
        ) : !data?.length ? (
          <div className="p-12 text-center">
            <Bell className="w-10 h-10 text-white/20 mx-auto mb-3" />
            <p className="text-white/50 text-sm">No notifications yet.</p>
          </div>
        ) : (
          data.map((n) => (
            <div key={n.id} className="p-4 flex items-start gap-3">
              <div
                className={`w-2 h-2 rounded-full mt-2 flex-shrink-0 ${
                  n.read ? "bg-white/20" : "bg-violet-400 animate-pulse"
                }`}
              />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium">{n.title}</p>
                {n.body && <p className="text-xs text-white/60 mt-0.5">{n.body}</p>}
                <p className="text-[10px] text-white/40 mt-1">
                  {new Date(n.created_at).toLocaleString()}
                </p>
              </div>
              {!n.read && (
                <button
                  onClick={() => markRead.mutate(n.id)}
                  className="text-[11px] text-violet-300 hover:text-violet-200"
                >
                  Mark read
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
