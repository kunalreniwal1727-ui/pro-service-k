import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Users as UsersIcon, Ban, ShieldCheck } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/admin/users")({
  component: UsersPage,
  head: () => ({
    meta: [
      { title: "User Management | ProService Admin" },
      { name: "description", content: "Review customer and professional account records in the ProService owner portal." },
      { property: "og:title", content: "User Management | ProService Admin" },
      { property: "og:description", content: "Review customer and professional account records in the ProService owner portal." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

type Row = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  city: string | null;
  suspended: boolean;
  created_at: string;
  roles: string[];
  bookings: number;
};

function UsersPage() {
  const qc = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ["admin-users"],
    queryFn: async () => {
      const [{ data: profiles }, { data: roles }, { data: bookings }] = await Promise.all([
        supabase.from("profiles").select("*").order("created_at", { ascending: false }),
        supabase.from("user_roles").select("user_id, role"),
        supabase.from("bookings").select("customer_id"),
      ]);
      const roleMap = new Map<string, string[]>();
      (roles ?? []).forEach((r: { user_id: string; role: string }) => {
        roleMap.set(r.user_id, [...(roleMap.get(r.user_id) ?? []), r.role]);
      });
      const bookCount = new Map<string, number>();
      (bookings ?? []).forEach((b: { customer_id: string }) => {
        bookCount.set(b.customer_id, (bookCount.get(b.customer_id) ?? 0) + 1);
      });
      return (profiles ?? []).map((p) => ({
        ...(p as Omit<Row, "roles" | "bookings">),
        roles: roleMap.get((p as { id: string }).id) ?? ["customer"],
        bookings: bookCount.get((p as { id: string }).id) ?? 0,
      })) as Row[];
    },
  });

  const suspendMut = useMutation({
    mutationFn: async (vars: { id: string; suspended: boolean }) => {
      const { error } = await supabase
        .from("profiles")
        .update({ suspended: vars.suspended })
        .eq("id", vars.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Updated");
      qc.invalidateQueries({ queryKey: ["admin-users"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Users</h1>
        <p className="text-sm text-white/50 mt-1">All registered accounts on the platform.</p>
      </div>

      <div className="rounded-2xl border border-white/[0.06] bg-[#101019] overflow-x-auto">
        {isLoading ? (
          <div className="p-12 text-center text-white/40 text-sm">Loading…</div>
        ) : !data?.length ? (
          <div className="p-12 text-center">
            <UsersIcon className="w-10 h-10 text-white/20 mx-auto mb-3" />
            <p className="text-white/50 text-sm">No users yet.</p>
          </div>
        ) : (
          <table className="w-full text-sm min-w-[760px]">
            <thead className="text-left text-[11px] uppercase tracking-wider text-white/40 border-b border-white/[0.06]">
              <tr>
                <th className="px-5 py-3">Name</th>
                <th className="px-5 py-3">Email</th>
                <th className="px-5 py-3">Phone</th>
                <th className="px-5 py-3">City</th>
                <th className="px-5 py-3">Roles</th>
                <th className="px-5 py-3">Bookings</th>
                <th className="px-5 py-3">Joined</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {data.map((u) => (
                <tr
                  key={u.id}
                  className="border-b border-white/[0.04] hover:bg-white/[0.02] transition"
                >
                  <td className="px-5 py-3 font-medium">{u.name || "—"}</td>
                  <td className="px-5 py-3 text-white/70">{u.email || "—"}</td>
                  <td className="px-5 py-3 text-white/70">{u.phone || "—"}</td>
                  <td className="px-5 py-3 text-white/70">{u.city || "—"}</td>
                  <td className="px-5 py-3">
                    <div className="flex gap-1">
                      {u.roles.map((r) => (
                        <span
                          key={r}
                          className={`text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded ${
                            r === "admin"
                              ? "bg-violet-500/15 text-violet-200 border border-violet-500/20"
                              : r === "professional"
                                ? "bg-emerald-500/15 text-emerald-200 border border-emerald-500/20"
                                : "bg-white/[0.05] text-white/60 border border-white/[0.08]"
                          }`}
                        >
                          {r}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="px-5 py-3 text-white/70">{u.bookings}</td>
                  <td className="px-5 py-3 text-white/50 text-xs">
                    {new Date(u.created_at).toLocaleDateString()}
                  </td>
                  <td className="px-5 py-3">
                    {u.suspended ? (
                      <span className="text-[10px] uppercase px-2 py-0.5 rounded bg-red-500/15 text-red-200 border border-red-500/20">
                        Suspended
                      </span>
                    ) : (
                      <span className="text-[10px] uppercase px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-200 border border-emerald-500/20">
                        Active
                      </span>
                    )}
                  </td>
                  <td className="px-5 py-3 text-right">
                    <button
                      onClick={() => suspendMut.mutate({ id: u.id, suspended: !u.suspended })}
                      disabled={suspendMut.isPending}
                      className={`text-xs px-2.5 py-1 rounded-md border transition ${
                        u.suspended
                          ? "bg-emerald-500/10 text-emerald-200 border-emerald-500/20 hover:bg-emerald-500/20"
                          : "bg-red-500/10 text-red-200 border-red-500/20 hover:bg-red-500/20"
                      }`}
                    >
                      {u.suspended ? (
                        <>
                          <ShieldCheck className="inline w-3 h-3 mr-1" />
                          Reactivate
                        </>
                      ) : (
                        <>
                          <Ban className="inline w-3 h-3 mr-1" />
                          Suspend
                        </>
                      )}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
