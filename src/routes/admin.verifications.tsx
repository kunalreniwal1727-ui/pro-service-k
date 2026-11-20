import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useState } from "react";
import { CheckCircle2, XCircle, RotateCcw, ShieldCheck, FileImage } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/admin/verifications")({
  component: VerificationsPage,
  head: () => ({
    meta: [
      { title: "Professional Verification | ProService Admin" },
      { name: "description", content: "Review professional identity submissions and verification-update requests in ProService." },
      { property: "og:title", content: "Professional Verification | ProService Admin" },
      { property: "og:description", content: "Review professional identity submissions and verification-update requests in ProService." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

type Pro = {
  id: string;
  user_id: string;
  name: string;
  category: string;
  city: string;
  phone: string | null;
  experience: number;
  rate: number;
  bio: string;
  address: string | null;
  working_radius_km: number;
  id_document_url: string | null;
  id_document_type: string | null;
  photo_url: string | null;
  verification_status: string;
  admin_notes: string | null;
  rejected_reason: string | null;
  created_at: string;
};

type UpdateRequest = {
  id: string;
  professional_id: string;
  user_id: string;
  id_document_type: "aadhaar" | "voter";
  id_document_url: string;
  status: "pending" | "approved" | "rejected";
  rejected_reason: string | null;
  created_at: string;
  professionals: { name: string; category: string; city: string } | null;
};

function VerificationsPage() {
  const [tab, setTab] = useState<"submissions" | "updates">("submissions");
  const [filter, setFilter] = useState<"pending" | "approved" | "rejected" | "resubmit">("pending");
  const qc = useQueryClient();
  const [selectedReq, setSelectedReq] = useState<UpdateRequest | null>(null);
  const [reqSignedUrl, setReqSignedUrl] = useState<string | null>(null);
  const [reqNotes, setReqNotes] = useState("");
  const [reqReason, setReqReason] = useState("");

  const { data: requests, isLoading: loadingReqs } = useQuery({
    queryKey: ["admin-vr", "pending"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("verification_requests")
        .select("id,professional_id,user_id,id_document_type,id_document_url,status,rejected_reason,created_at,professionals(name,category,city)")
        .eq("status", "pending")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as UpdateRequest[];
    },
    enabled: tab === "updates",
  });

  const openReq = async (r: UpdateRequest) => {
    setSelectedReq(r);
    setReqNotes("");
    setReqReason("");
    setReqSignedUrl(null);
    const { data } = await supabase.storage.from("documents").createSignedUrl(r.id_document_url, 60 * 5);
    setReqSignedUrl(data?.signedUrl ?? null);
  };

  const decideReqMut = useMutation({
    mutationFn: async (vars: { id: string; action: "approve" | "reject"; notes: string; reason: string }) => {
      if (vars.action === "approve") {
        const { error } = await supabase.rpc("approve_verification_request", { _id: vars.id, _notes: vars.notes || undefined });
        if (error) throw error;
      } else {
        const { error } = await supabase.rpc("reject_verification_request", { _id: vars.id, _reason: vars.reason || "Not approved" });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      toast.success("Decision recorded");
      qc.invalidateQueries({ queryKey: ["admin-vr"] });
      qc.invalidateQueries({ queryKey: ["admin-pros"] });
      setSelectedReq(null);
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const [selected, setSelected] = useState<Pro | null>(null);
  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [notes, setNotes] = useState("");
  const [reason, setReason] = useState("");

  const { data: pros, isLoading } = useQuery({
    queryKey: ["admin-pros", filter],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("professionals")
        .select("*")
        .eq("verification_status", filter)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Pro[];
    },
  });

  const openPro = async (p: Pro) => {
    setSelected(p);
    setNotes(p.admin_notes ?? "");
    setReason(p.rejected_reason ?? "");
    setSignedUrl(null);
    if (p.id_document_url) {
      const { data } = await supabase.storage
        .from("documents")
        .createSignedUrl(p.id_document_url, 60 * 5);
      setSignedUrl(data?.signedUrl ?? null);
    }
  };

  const updateMut = useMutation({
    mutationFn: async (vars: {
      id: string;
      status: "approved" | "rejected" | "resubmit";
      user_id: string;
      notes: string;
      reason?: string;
    }) => {
      const patch: {
        verification_status: "approved" | "rejected" | "resubmit";
        admin_notes: string | null;
        verified_at?: string;
        rejected_reason?: string | null;
      } = {
        verification_status: vars.status,
        admin_notes: vars.notes || null,
      };
      if (vars.status === "approved") patch.verified_at = new Date().toISOString();
      if (vars.status !== "approved") patch.rejected_reason = vars.reason || null;

      const { error } = await supabase.from("professionals").update(patch).eq("id", vars.id);
      if (error) throw error;

      const map = {
        approved: {
          title: "Your professional account has been approved 🎉",
          body: "You are now live and visible to customers.",
        },
        rejected: {
          title: "Your verification was rejected",
          body: vars.reason || "Please contact support for details.",
        },
        resubmit: {
          title: "We need additional information",
          body: vars.reason || "Please re-upload your documents.",
        },
      } as const;
      const m = map[vars.status];
      await supabase.from("notifications").insert({
        user_id: vars.user_id,
        type: "system",
        title: m.title,
        body: m.body,
        link: "/dashboard",
      });
    },
    onSuccess: () => {
      toast.success("Updated");
      qc.invalidateQueries({ queryKey: ["admin-pros"] });
      qc.invalidateQueries({ queryKey: ["admin-stats"] });
      setSelected(null);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Professional verifications</h1>
          <p className="text-sm text-white/50 mt-1">Review identity submissions and update requests.</p>
        </div>
        <div className="flex gap-1 p-1 rounded-lg bg-white/[0.04] border border-white/[0.06]">
          <button
            onClick={() => setTab("submissions")}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition ${tab === "submissions" ? "bg-white/[0.08] text-white" : "text-white/50 hover:text-white"}`}
          >New submissions</button>
          <button
            onClick={() => setTab("updates")}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition ${tab === "updates" ? "bg-white/[0.08] text-white" : "text-white/50 hover:text-white"}`}
          >Update requests{requests?.length ? ` (${requests.length})` : ""}</button>
        </div>
      </div>

      {tab === "submissions" && (
      <div className="flex justify-end">
        <div className="flex gap-1 p-1 rounded-lg bg-white/[0.04] border border-white/[0.06]">
          {(["pending", "approved", "rejected", "resubmit"] as const).map((s) => (
            <button
              key={s}
              onClick={() => setFilter(s)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium capitalize transition ${
                filter === s ? "bg-white/[0.08] text-white" : "text-white/50 hover:text-white"
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>
      )}

      {tab === "submissions" && (
      <div className="rounded-2xl border border-white/[0.06] bg-[#101019] overflow-hidden">
        {isLoading ? (
          <div className="p-12 text-center text-white/40 text-sm">Loading…</div>
        ) : !pros?.length ? (
          <div className="p-12 text-center">
            <ShieldCheck className="w-10 h-10 text-white/20 mx-auto mb-3" />
            <p className="text-white/50 text-sm">No {filter} verifications.</p>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead className="text-left text-[11px] uppercase tracking-wider text-white/40 border-b border-white/[0.06]">
              <tr>
                <th className="px-5 py-3">Name</th>
                <th className="px-5 py-3">Category</th>
                <th className="px-5 py-3">City</th>
                <th className="px-5 py-3">Submitted</th>
                <th className="px-5 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {pros.map((p) => (
                <tr key={p.id} className="border-b border-white/[0.04] hover:bg-white/[0.02] transition">
                  <td className="px-5 py-4 font-medium">{p.name}</td>
                  <td className="px-5 py-4 text-white/70 capitalize">{p.category}</td>
                  <td className="px-5 py-4 text-white/70">{p.city}</td>
                  <td className="px-5 py-4 text-white/50 text-xs">{new Date(p.created_at).toLocaleDateString()}</td>
                  <td className="px-5 py-4 text-right">
                    <button onClick={() => openPro(p)} className="text-xs px-3 py-1.5 rounded-md bg-violet-500/15 text-violet-200 hover:bg-violet-500/25 border border-violet-500/20 transition">Review</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      )}

      {tab === "updates" && (
      <div className="rounded-2xl border border-white/[0.06] bg-[#101019] overflow-hidden">
        {loadingReqs ? (
          <div className="p-12 text-center text-white/40 text-sm">Loading…</div>
        ) : !requests?.length ? (
          <div className="p-12 text-center">
            <ShieldCheck className="w-10 h-10 text-white/20 mx-auto mb-3" />
            <p className="text-white/50 text-sm">No pending verification update requests.</p>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead className="text-left text-[11px] uppercase tracking-wider text-white/40 border-b border-white/[0.06]">
              <tr>
                <th className="px-5 py-3">Professional</th>
                <th className="px-5 py-3">New ID type</th>
                <th className="px-5 py-3">City</th>
                <th className="px-5 py-3">Requested</th>
                <th className="px-5 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {requests.map((r) => (
                <tr key={r.id} className="border-b border-white/[0.04] hover:bg-white/[0.02] transition">
                  <td className="px-5 py-4 font-medium">{r.professionals?.name ?? "—"}</td>
                  <td className="px-5 py-4 text-white/70 capitalize">{r.id_document_type}</td>
                  <td className="px-5 py-4 text-white/70">{r.professionals?.city ?? "—"}</td>
                  <td className="px-5 py-4 text-white/50 text-xs">{new Date(r.created_at).toLocaleDateString()}</td>
                  <td className="px-5 py-4 text-right">
                    <button onClick={() => openReq(r)} className="text-xs px-3 py-1.5 rounded-md bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25 border border-emerald-500/20 transition">Review update</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      )}

      <Dialog open={!!selectedReq} onOpenChange={(o) => !o && setSelectedReq(null)}>
        <DialogContent className="max-w-2xl bg-[#101019] border-white/10 text-white">
          <DialogHeader>
            <DialogTitle className="text-white">Verification update — {selectedReq?.professionals?.name}</DialogTitle>
          </DialogHeader>
          {selectedReq && (
            <div className="space-y-4">
              <div className="grid sm:grid-cols-2 gap-3 text-sm">
                <Field label="New ID type" value={selectedReq.id_document_type} />
                <Field label="Requested" value={new Date(selectedReq.created_at).toLocaleString()} />
              </div>
              <div>
                <p className="text-xs uppercase tracking-wider text-white/40 mb-2">New document</p>
                {reqSignedUrl ? (
                  <a href={reqSignedUrl} target="_blank" rel="noreferrer" className="block">
                    <img src={reqSignedUrl} alt="New ID" className="w-full max-h-72 object-contain rounded-lg border border-white/10 bg-black" />
                  </a>
                ) : (
                  <div className="rounded-lg border border-white/10 bg-black/30 p-6 text-center text-white/40 text-sm flex items-center justify-center gap-2">
                    <FileImage className="w-4 h-4" /> Loading document…
                  </div>
                )}
              </div>
              <div className="space-y-2">
                <label className="text-xs uppercase tracking-wider text-white/40">Internal admin notes (on approve)</label>
                <Textarea value={reqNotes} onChange={(e) => setReqNotes(e.target.value)} rows={2} className="bg-black/30 border-white/10 text-white" />
              </div>
              <div className="space-y-2">
                <label className="text-xs uppercase tracking-wider text-white/40">Reason (shown to user on reject)</label>
                <Textarea value={reqReason} onChange={(e) => setReqReason(e.target.value)} rows={2} className="bg-black/30 border-white/10 text-white" />
              </div>
              <div className="flex flex-wrap gap-2 pt-2 border-t border-white/[0.06]">
                <Button onClick={() => decideReqMut.mutate({ id: selectedReq.id, action: "approve", notes: reqNotes, reason: "" })} disabled={decideReqMut.isPending} className="bg-emerald-500 hover:bg-emerald-600 text-white">
                  <CheckCircle2 className="w-4 h-4 mr-1.5" /> Approve update
                </Button>
                <Button onClick={() => decideReqMut.mutate({ id: selectedReq.id, action: "reject", notes: "", reason: reqReason })} disabled={decideReqMut.isPending} variant="destructive">
                  <XCircle className="w-4 h-4 mr-1.5" /> Reject update
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
        <DialogContent className="max-w-2xl bg-[#101019] border-white/10 text-white">
          <DialogHeader>
            <DialogTitle className="text-white">{selected?.name}</DialogTitle>
          </DialogHeader>
          {selected && (
            <div className="space-y-4">
              <div className="grid sm:grid-cols-2 gap-3 text-sm">
                <Field label="Category" value={selected.category} />
                <Field label="City" value={selected.city} />
                <Field label="Phone" value={selected.phone ?? "—"} />
                <Field label="Experience" value={`${selected.experience} yr`} />
                <Field label="Rate" value={`₹${selected.rate}/hr`} />
                <Field label="Working radius" value={`${selected.working_radius_km} km`} />
                <Field label="Address" value={selected.address ?? "—"} className="sm:col-span-2" />
                <Field label="Bio" value={selected.bio || "—"} className="sm:col-span-2" />
              </div>

              <div>
                <p className="text-xs uppercase tracking-wider text-white/40 mb-2">
                  Government ID ({selected.id_document_type ?? "not uploaded"})
                </p>
                {signedUrl ? (
                  <a href={signedUrl} target="_blank" rel="noreferrer" className="block">
                    <img
                      src={signedUrl}
                      alt="Government ID"
                      className="w-full max-h-72 object-contain rounded-lg border border-white/10 bg-black"
                    />
                  </a>
                ) : (
                  <div className="rounded-lg border border-white/10 bg-black/30 p-6 text-center text-white/40 text-sm flex items-center justify-center gap-2">
                    <FileImage className="w-4 h-4" />
                    {selected.id_document_url ? "Loading document…" : "No document uploaded"}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-xs uppercase tracking-wider text-white/40">
                  Internal admin notes
                </label>
                <Textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={2}
                  className="bg-black/30 border-white/10 text-white"
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs uppercase tracking-wider text-white/40">
                  Reason (shown to user on reject / resubmit)
                </label>
                <Textarea
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  rows={2}
                  className="bg-black/30 border-white/10 text-white"
                />
              </div>

              <div className="flex flex-wrap gap-2 pt-2 border-t border-white/[0.06]">
                <Button
                  onClick={() =>
                    updateMut.mutate({
                      id: selected.id,
                      user_id: selected.user_id,
                      status: "approved",
                      notes,
                    })
                  }
                  disabled={updateMut.isPending}
                  className="bg-emerald-500 hover:bg-emerald-600 text-white"
                >
                  <CheckCircle2 className="w-4 h-4 mr-1.5" />
                  Approve
                </Button>
                <Button
                  onClick={() =>
                    updateMut.mutate({
                      id: selected.id,
                      user_id: selected.user_id,
                      status: "resubmit",
                      notes,
                      reason,
                    })
                  }
                  disabled={updateMut.isPending}
                  variant="secondary"
                  className="bg-amber-500/15 hover:bg-amber-500/25 text-amber-100 border border-amber-500/20"
                >
                  <RotateCcw className="w-4 h-4 mr-1.5" />
                  Request re-upload
                </Button>
                <Button
                  onClick={() =>
                    updateMut.mutate({
                      id: selected.id,
                      user_id: selected.user_id,
                      status: "rejected",
                      notes,
                      reason,
                    })
                  }
                  disabled={updateMut.isPending}
                  variant="destructive"
                >
                  <XCircle className="w-4 h-4 mr-1.5" />
                  Reject
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Field({ label, value, className = "" }: { label: string; value: string; className?: string }) {
  return (
    <div className={className}>
      <p className="text-[10px] uppercase tracking-wider text-white/40">{label}</p>
      <p className="text-sm mt-0.5">{value}</p>
    </div>
  );
}
