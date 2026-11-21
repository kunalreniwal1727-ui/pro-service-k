import { Button } from "@/components/ui/button";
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
        <h1 className="text-2xl font-bold tracking-normal">Users</h1>
        <p className="text-sm text-muted-foreground mt-1">All registered accounts on the platform.</p>
      </div>

      <div className="rounded-lg border border-border bg-surface overflow-hidden">
        {isLoading ? (
          <div className="p-12 text-center text-muted-foreground text-sm">Loading…</div>
        ) : !data?.length ? (
          <div className="p-12 text-center">
            <UsersIcon className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
            <p className="text-muted-foreground text-sm">No users yet.</p>
          </div>
        ) : (
          <table className="w-full text-sm ">
            <thead className="text-left text-[11px] uppercase tracking-normalr text-muted-foreground border-b border-border">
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
                  className="border-b border-border hover:bg-secondary transition"
                >
                  <td data-label="Name" className="px-5 py-3 font-medium">{u.name || "—"}</td>
                  <td data-label="Email" className="px-5 py-3 text-muted-foreground">{u.email || "—"}</td>
                  <td data-label="Phone" className="px-5 py-3 text-muted-foreground">{u.phone || "—"}</td>
                  <td data-label="City" className="px-5 py-3 text-muted-foreground">{u.city || "—"}</td>
                  <td data-label="Roles" className="px-5 py-3">
                    <div className="flex gap-1">
                      {u.roles.map((r) => (
                        <span
                          key={r}
                          className={`text-[10px] uppercase tracking-normalr px-1.5 py-0.5 rounded ${
                            r === "admin"
                              ? "bg-primary/15 text-primary border border-primary/20"
                              : r === "professional"
                                ? "bg-success/15 text-success border border-success/20"
                                : "bg-secondary text-muted-foreground border border-border"
                          }`}
                        >
                          {r}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td data-label="Bookings" className="px-5 py-3 text-muted-foreground">{u.bookings}</td>
                  <td data-label="Joined" className="px-5 py-3 text-muted-foreground text-xs">
                    {new Date(u.created_at).toLocaleDateString()}
                  </td>
                  <td data-label="Status" className="px-5 py-3">
                    {u.suspended ? (
                      <span className="text-[10px] uppercase px-2 py-0.5 rounded bg-destructive/15 text-destructive border border-destructive/20">
                        Suspended
                      </span>
                    ) : (
                      <span className="text-[10px] uppercase px-2 py-0.5 rounded bg-success/15 text-success border border-success/20">
                        Active
                      </span>
                    )}
                  </td>
                  <td data-label="Action" className="px-5 py-3 text-right">
                    <Button variant="ghost"
                      onClick={() => suspendMut.mutate({ id: u.id, suspended: !u.suspended })}
                      disabled={suspendMut.isPending}
                      className={`text-xs px-2.5 py-1 rounded-md border transition ${
                        u.suspended
                          ? "bg-success/10 text-success border-success/20 hover:bg-success/20"
                          : "bg-destructive/10 text-destructive border-destructive/20 hover:bg-destructive/20"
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
                    </Button>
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
