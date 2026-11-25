import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { CalendarDays } from "lucide-react";

export const Route = createFileRoute("/_authenticated/admin/bookings")({
  component: BookingsPage,
  head: () => ({
    meta: [
      { title: "Booking Management | ProService Admin" },
      { name: "description", content: "Review and manage marketplace bookings from the ProService owner portal." },
      { property: "og:title", content: "Booking Management | ProService Admin" },
      { property: "og:description", content: "Review and manage marketplace bookings from the ProService owner portal." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

type B = {
  id: string;
  category: string;
  date: string;
  time: string;
  address: string;
  price: number;
  status: string;
  payment_status: string;
  created_at: string;
  professional: { name: string } | null;
};

function BookingsPage() {
  const { data, isLoading } = useQuery({
    queryKey: ["admin-bookings"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("bookings")
        .select("*, professional:professionals(name)")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as B[];
    },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-normal">Bookings</h1>
        <p className="text-sm text-muted-foreground mt-1">All bookings across the platform.</p>
      </div>

      <div className="rounded-lg border border-border bg-surface overflow-hidden">
        {isLoading ? (
          <div className="p-12 text-center text-muted-foreground text-sm">Loading…</div>
        ) : !data?.length ? (
          <div className="p-12 text-center">
            <CalendarDays className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
            <p className="text-muted-foreground text-sm">No bookings yet.</p>
          </div>
        ) : (
          <table className="w-full text-sm ">
            <thead className="text-left text-[11px] uppercase tracking-normalr text-muted-foreground border-b border-border">
              <tr>
                <th className="px-5 py-3">Service</th>
                <th className="px-5 py-3">Professional</th>
                <th className="px-5 py-3">Date</th>
                <th className="px-5 py-3">Address</th>
                <th className="px-5 py-3">Price</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3">Payment</th>
              </tr>
            </thead>
            <tbody>
              {data.map((b) => (
                <tr key={b.id} className="border-b border-border hover:bg-secondary">
                  <td data-label="Service" className="px-5 py-3 capitalize">{b.category}</td>
                  <td data-label="Professional" className="px-5 py-3 text-muted-foreground">{b.professional?.name ?? "—"}</td>
                  <td data-label="Date" className="px-5 py-3 text-muted-foreground">
                    {b.date} · {b.time}
                  </td>
                  <td data-label="Address" className="px-5 py-3 text-muted-foreground text-xs max-w-[220px] truncate">
                    {b.address}
                  </td>
                  <td data-label="Price" className="px-5 py-3">₹{Number(b.price).toLocaleString("en-IN")}</td>
                  <td data-label="Status" className="px-5 py-3">
                    <StatusBadge status={b.status} />
                  </td>
                  <td data-label="Payment" className="px-5 py-3">
                    <StatusBadge status={b.payment_status} />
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

function StatusBadge({ status }: { status: string }) {
  const tone =
    status === "completed" || status === "paid" || status === "confirmed"
      ? "bg-success/15 text-success border-success/20"
      : status === "cancelled" || status === "refunded"
        ? "bg-destructive/15 text-destructive border-destructive/20"
        : "bg-warning/15 text-warning-foreground border-warning/20";
  return (
    <span className={`text-[10px] uppercase tracking-normalr px-2 py-0.5 rounded border ${tone}`}>
      {status}
    </span>
  );
}
