import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { CATEGORIES } from "@/lib/types";
import { Camera, Upload, Loader2, ShieldCheck, ShieldAlert, FileImage, Clock } from "lucide-react";
import { toast } from "sonner";

interface Pro {
  id: string;
  name: string;
  category: string;
  city: string;
  phone: string | null;
  experience: number;
  rate: number;
  working_radius_km: number;
  bio: string;
  photo_url: string | null;
  id_document_type: "aadhaar" | "voter" | null;
  id_document_url: string | null;
  verification_status: "pending" | "approved" | "rejected" | "resubmit";
}

interface VerificationRequest {
  id: string;
  status: "pending" | "approved" | "rejected";
  id_document_type: "aadhaar" | "voter";
  rejected_reason: string | null;
  created_at: string;
}

export function ProEditor({ proId }: { proId: string }) {
  const { user, refreshProfile } = useAuth();
  const photoRef = useRef<HTMLInputElement>(null);
  const idRef = useRef<HTMLInputElement>(null);
  const [pro, setPro] = useState<Pro | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [uploadingId, setUploadingId] = useState(false);
  const [submittingReq, setSubmittingReq] = useState(false);
  const [form, setForm] = useState<Pro | null>(null);
  const [pendingReq, setPendingReq] = useState<VerificationRequest | null>(null);
  const [newIdType, setNewIdType] = useState<"aadhaar" | "voter">("aadhaar");
  const [newIdPath, setNewIdPath] = useState<string | null>(null);

  const loadPending = async () => {
    const { data } = await supabase
      .from("verification_requests")
      .select("id,status,id_document_type,rejected_reason,created_at")
      .eq("professional_id", proId)
      .eq("status", "pending")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    setPendingReq((data as VerificationRequest) ?? null);
  };

  useEffect(() => {
    let active = true;
    (async () => {
      const { data, error } = await supabase
        .from("professionals")
        .select(
          "id,user_id,name,category,city,experience,rate,working_radius_km,bio,photo_url,verification_status",
        )
        .eq("id", proId)
        .maybeSingle();
      if (!active) return;
      if (error) toast.error(error.message);
      if (data) {
        const { data: privateData, error: privateError } = await supabase.rpc("get_my_professional_private_data", { _professional_id: proId });
        if (privateError) {
          toast.error(privateError.message);
          setLoading(false);
          return;
        }
        const privateValues = privateData && typeof privateData === "object" && !Array.isArray(privateData) ? privateData : {};
        const profileData: Pro = {
          ...(data as Omit<Pro, "phone" | "address" | "id_document_type" | "id_document_url">),
          phone: typeof privateValues["phone"] === "string" ? privateValues["phone"] : null,
          id_document_type: privateValues["id_document_type"] === "voter" ? "voter" : privateValues["id_document_type"] === "aadhaar" ? "aadhaar" : null,
          id_document_url: typeof privateValues["id_document_url"] === "string" ? privateValues["id_document_url"] : null,
        };
        setPro(profileData);
        setForm(profileData);
        setNewIdType(profileData.id_document_type ?? "aadhaar");
      }
      await loadPending();
      setLoading(false);
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [proId]);

  if (loading || !form || !pro) {
    return <div className="h-48 rounded-lg bg-muted animate-pulse" />;
  }

  const uploadPhoto = async (file: File) => {
    if (!user) return;
    if (!file.type.startsWith("image/")) return toast.error("Please choose an image");
    if (file.size > 8 * 1024 * 1024) return toast.error("Image must be under 8MB");
    setUploadingPhoto(true);
    const ext = file.name.split(".").pop() || "jpg";
    const path = `${user.id}/${Date.now()}.${ext}`;
    const { error } = await supabase.storage.from("pros").upload(path, file, { upsert: true });
    if (error) {
      setUploadingPhoto(false);
      return toast.error(error.message);
    }
    const { data } = supabase.storage.from("pros").getPublicUrl(path);
    setForm({ ...form, photo_url: data.publicUrl });
    setUploadingPhoto(false);
    toast.success("Photo updated — save to apply");
  };

  const uploadId = async (file: File) => {
    if (!user) return;
    if (!file.type.startsWith("image/") && file.type !== "application/pdf")
      return toast.error("Upload an image or PDF");
    if (file.size > 8 * 1024 * 1024) return toast.error("File must be under 8MB");
    setUploadingId(true);
    const ext = file.name.split(".").pop() || "jpg";
    const path = `${user.id}/id-req-${Date.now()}.${ext}`;
    const { error } = await supabase.storage
      .from("documents")
      .upload(path, file, { upsert: true });
    if (error) {
      setUploadingId(false);
      return toast.error(error.message);
    }
    setNewIdPath(path);
    setUploadingId(false);
    toast.success("Document attached — submit for admin review");
  };

  const submitVerificationRequest = async () => {
    if (!user || !newIdPath) return toast.error("Upload a document first");
    setSubmittingReq(true);
    const { error } = await supabase.from("verification_requests").insert({
      professional_id: pro.id,
      user_id: user.id,
      id_document_type: newIdType,
      id_document_url: newIdPath,
    });
    setSubmittingReq(false);
    if (error) return toast.error(error.message);
    setNewIdPath(null);
    toast.success("Verification update submitted — admin will review shortly");
    await loadPending();
  };

  const save = async () => {
    if (!user) return;
    if (form.bio.trim().length < 10) return toast.error("Bio must be at least 10 characters");
    setSaving(true);
    // NOTE: id_document_type / id_document_url are intentionally excluded — those go through verification_requests.
    const { error } = await supabase
      .from("professionals")
      .update({
        name: form.name.trim(),
        category: form.category,
        city: form.city.trim(),
        phone: form.phone?.trim() || null,
        experience: Math.max(0, Number(form.experience) || 0),
        rate: Math.max(1, Number(form.rate) || 0),
        working_radius_km: Math.max(1, Number(form.working_radius_km) || 1),
        bio: form.bio.trim(),
        photo_url: form.photo_url || null,
      })
      .eq("id", pro.id);
    setSaving(false);
    if (error) return toast.error(error.message);
    await refreshProfile();
    toast.success("Professional profile updated");
    setPro({ ...pro, ...form });
  };

  const isVerified = pro.verification_status === "approved";

  return (
    <div className="form-section space-y-6">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h2 className="font-semibold text-base">Professional profile</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Edit your service details freely. Identity documents go through secure admin review.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {isVerified ? (
            <span className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full bg-success/15 text-success border border-success/20">
              <ShieldCheck className="w-3.5 h-3.5" /> Verified
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full bg-warning/15 text-warning-foreground border border-warning/20">
              <ShieldAlert className="w-3.5 h-3.5" /> {pro.verification_status}
            </span>
          )}
          {pendingReq && (
            <span className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full bg-primary/15 text-primary border border-primary/20">
              <Clock className="w-3.5 h-3.5" /> Verification update pending
            </span>
          )}
        </div>
      </div>

      {/* Photo */}
      <div className="flex flex-col sm:flex-row items-center gap-4">
        {form.photo_url ? (
          <img src={form.photo_url} alt="Pro" className="w-20 h-20 rounded-lg object-cover border border-border" />
        ) : (
          <div className="w-20 h-20 rounded-lg bg-secondary grid place-items-center text-muted-foreground">
            <Camera className="w-6 h-6" />
          </div>
        )}
        <Button type="button" variant="outline" size="sm" onClick={() => photoRef.current?.click()} disabled={uploadingPhoto} className="rounded-lg">
          {uploadingPhoto ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
          Change photo
        </Button>
        <input ref={photoRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadPhoto(f); e.target.value = ""; }} />
      </div>

      <div className="grid sm:grid-cols-2 gap-4">
        <div>
          <Label className="text-xs">Display name</Label>
          <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="rounded-lg h-11 mt-1" maxLength={80} />
        </div>
        <div>
          <Label className="text-xs">Phone</Label>
          <Input value={form.phone ?? ""} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="rounded-lg h-11 mt-1" maxLength={20} />
        </div>
        <div>
          <Label className="text-xs">City</Label>
          <Input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} className="rounded-lg h-11 mt-1" maxLength={60} />
        </div>
        <div>
          <Label className="text-xs">Service category</Label>
          <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="w-full rounded-lg h-11 mt-1 border border-input bg-transparent px-3 text-sm">
            {CATEGORIES.map((c) => (<option key={c.id} value={c.id}>{c.name}</option>))}
          </select>
        </div>
        <div>
          <Label className="text-xs">Experience (yrs)</Label>
          <Input type="number" min={0} value={form.experience} onChange={(e) => setForm({ ...form, experience: +e.target.value })} className="rounded-lg h-11 mt-1" />
        </div>
        <div>
          <Label className="text-xs">Hourly rate (₹)</Label>
          <Input type="number" min={1} value={form.rate} onChange={(e) => setForm({ ...form, rate: +e.target.value })} className="rounded-lg h-11 mt-1" />
        </div>
        <div>
          <Label className="text-xs">Working radius (km)</Label>
          <Input type="number" min={1} max={100} value={form.working_radius_km} onChange={(e) => setForm({ ...form, working_radius_km: +e.target.value })} className="rounded-lg h-11 mt-1" />
        </div>
      </div>

      <div>
        <Label className="text-xs">About your service ({form.bio.length}/400)</Label>
        <Textarea rows={4} maxLength={400} value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} className="rounded-lg mt-1" />
      </div>

      <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2 border-t border-border">
        <Button type="button" variant="ghost" onClick={() => setForm(pro)} disabled={saving} className="rounded-lg">Cancel</Button>
        <Button type="button" onClick={save} disabled={saving} className="rounded-lg bg-primary text-primary-foreground">
          {saving && <Loader2 className="w-4 h-4 animate-spin" />}
          Save changes
        </Button>
      </div>

      {/* Identity verification — separate secure flow */}
      <div className="space-y-4 border-t border-border pt-6">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-lg bg-success/15 grid place-items-center">
            <ShieldCheck className="w-5 h-5 text-success" />
          </div>
          <div className="flex-1">
            <p className="text-sm font-semibold">Identity verification</p>
            <p className="text-xs text-muted-foreground mt-0.5">
              Your active document stays in effect during review. Aadhaar / Voter ID changes require manual admin approval to prevent fraud.
            </p>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-3 text-xs">
          <div className="border-l-2 border-primary/20 pl-3 py-2">
            <p className="text-[10px] uppercase tracking-normalr text-muted-foreground">Active document</p>
            <p className="mt-1 font-medium capitalize">{pro.id_document_type ?? "—"}</p>
            <p className="mt-0.5 text-muted-foreground">
              {isVerified ? "Verified by admin" : `Status: ${pro.verification_status}`}
            </p>
          </div>
          <div className="border-l-2 border-primary/20 pl-3 py-2">
            <p className="text-[10px] uppercase tracking-normalr text-muted-foreground">Update request</p>
            <p className="mt-1 font-medium">
              {pendingReq ? "Pending admin review" : "No pending request"}
            </p>
            {pendingReq && (
              <p className="mt-0.5 text-muted-foreground">
                Submitted {new Date(pendingReq.created_at).toLocaleDateString()} ({pendingReq.id_document_type})
              </p>
            )}
          </div>
        </div>

        {pendingReq ? (
          <div className="rounded-lg border border-primary/20 bg-primary/5 p-3 text-xs text-primary">
            We'll notify you as soon as the admin reviews your new document. You cannot submit another request until this one is decided.
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-xs font-medium">Request a verification update</p>
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <Label className="text-xs">New ID type</Label>
                <select
                  value={newIdType}
                  onChange={(e) => setNewIdType(e.target.value as "aadhaar" | "voter")}
                  className="w-full rounded-lg h-11 mt-1 border border-input bg-transparent px-3 text-sm"
                >
                  <option value="aadhaar">Aadhaar Card</option>
                  <option value="voter">Voter ID</option>
                </select>
              </div>
              <div className="flex items-end">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => idRef.current?.click()}
                  disabled={uploadingId}
                  className="rounded-lg w-full h-11"
                >
                  {uploadingId ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileImage className="w-4 h-4" />}
                  {newIdPath ? "Replace document" : "Upload new document"}
                </Button>
                <input
                  ref={idRef}
                  type="file"
                  accept="image/*,application/pdf"
                  hidden
                  onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadId(f); e.target.value = ""; }}
                />
              </div>
            </div>
            {newIdPath && (
              <p className="text-xs text-muted-foreground">
                Document attached. Submit below for admin review — your existing verification stays active until approved.
              </p>
            )}
            <Button
              type="button"
              onClick={submitVerificationRequest}
              disabled={!newIdPath || submittingReq}
              className="rounded-lg w-full sm:w-auto bg-primary text-foreground"
            >
              {submittingReq && <Loader2 className="w-4 h-4 animate-spin mr-1.5" />}
              <ShieldCheck className="w-4 h-4 mr-1.5" />
              Request Verification Update
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
