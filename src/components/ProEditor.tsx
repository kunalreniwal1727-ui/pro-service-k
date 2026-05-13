import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { CATEGORIES } from "@/lib/types";
import { Camera, Upload, Loader2, ShieldAlert, FileImage, X } from "lucide-react";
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

export function ProEditor({ proId }: { proId: string }) {
  const { user, refreshProfile } = useAuth();
  const photoRef = useRef<HTMLInputElement>(null);
  const idRef = useRef<HTMLInputElement>(null);
  const [pro, setPro] = useState<Pro | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [uploadingId, setUploadingId] = useState(false);
  const [form, setForm] = useState<Pro | null>(null);
  const [newIdPath, setNewIdPath] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    supabase
      .from("professionals")
      .select(
        "id,name,category,city,phone,experience,rate,working_radius_km,bio,photo_url,id_document_type,id_document_url,verification_status",
      )
      .eq("id", proId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!active) return;
        if (error) toast.error(error.message);
        if (data) {
          setPro(data as Pro);
          setForm(data as Pro);
        }
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [proId]);

  if (loading || !form || !pro) {
    return <div className="h-48 rounded-2xl bg-muted animate-pulse" />;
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
    const path = `${user.id}/id-${Date.now()}.${ext}`;
    const { error } = await supabase.storage
      .from("documents")
      .upload(path, file, { upsert: true });
    if (error) {
      setUploadingId(false);
      return toast.error(error.message);
    }
    setNewIdPath(path);
    setUploadingId(false);
    toast.success("Document attached — save to submit for re-verification");
  };

  const idChanged =
    !!newIdPath || form.id_document_type !== pro.id_document_type;

  const save = async () => {
    if (!user) return;
    if (form.bio.trim().length < 10) return toast.error("Bio must be at least 10 characters");
    setSaving(true);
    const baseUpdate = {
      name: form.name.trim(),
      category: form.category,
      city: form.city.trim(),
      phone: form.phone?.trim() || null,
      experience: Math.max(0, Number(form.experience) || 0),
      rate: Math.max(1, Number(form.rate) || 0),
      working_radius_km: Math.max(1, Number(form.working_radius_km) || 1),
      bio: form.bio.trim(),
      photo_url: form.photo_url || null,
      id_document_type: form.id_document_type,
    };
    const update = newIdPath
      ? {
          ...baseUpdate,
          id_document_url: newIdPath,
          verification_status: "pending" as const,
          verified_at: null,
          rejected_reason: null,
        }
      : baseUpdate;
    const { error } = await supabase
      .from("professionals")
      .update(update)
      .eq("id", pro.id);
    setSaving(false);
    if (error) return toast.error(error.message);
    setNewIdPath(null);
    await refreshProfile();
    if (newIdPath) {
      toast.success("Saved — your account is under review");
    } else {
      toast.success("Professional profile updated");
    }
    // refresh local
    setPro({ ...form, ...(newIdPath ? { verification_status: "pending" } : {}) });
  };

  return (
    <div className="rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-soft space-y-6">
      <div>
        <h2 className="font-semibold text-base">Professional profile</h2>
        <p className="text-xs text-muted-foreground mt-0.5">
          Update your service details. Changes to your ID document will trigger re-verification.
        </p>
      </div>

      {/* Photo */}
      <div className="flex flex-col sm:flex-row items-center gap-4">
        {form.photo_url ? (
          <img
            src={form.photo_url}
            alt="Pro"
            className="w-20 h-20 rounded-2xl object-cover border border-border"
          />
        ) : (
          <div className="w-20 h-20 rounded-2xl bg-secondary grid place-items-center text-muted-foreground">
            <Camera className="w-6 h-6" />
          </div>
        )}
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => photoRef.current?.click()}
          disabled={uploadingPhoto}
          className="rounded-xl"
        >
          {uploadingPhoto ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
          Change photo
        </Button>
        <input
          ref={photoRef}
          type="file"
          accept="image/*"
          capture="environment"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) uploadPhoto(f);
            e.target.value = "";
          }}
        />
      </div>

      <div className="grid sm:grid-cols-2 gap-4">
        <div>
          <Label className="text-xs">Display name</Label>
          <Input
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className="rounded-xl h-11 mt-1"
            maxLength={80}
          />
        </div>
        <div>
          <Label className="text-xs">Phone</Label>
          <Input
            value={form.phone ?? ""}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            className="rounded-xl h-11 mt-1"
            maxLength={20}
          />
        </div>
        <div>
          <Label className="text-xs">City</Label>
          <Input
            value={form.city}
            onChange={(e) => setForm({ ...form, city: e.target.value })}
            className="rounded-xl h-11 mt-1"
            maxLength={60}
          />
        </div>
        <div>
          <Label className="text-xs">Service category</Label>
          <select
            value={form.category}
            onChange={(e) => setForm({ ...form, category: e.target.value })}
            className="w-full rounded-xl h-11 mt-1 border border-input bg-transparent px-3 text-sm"
          >
            {CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <Label className="text-xs">Experience (yrs)</Label>
          <Input
            type="number"
            min={0}
            value={form.experience}
            onChange={(e) => setForm({ ...form, experience: +e.target.value })}
            className="rounded-xl h-11 mt-1"
          />
        </div>
        <div>
          <Label className="text-xs">Hourly rate (₹)</Label>
          <Input
            type="number"
            min={1}
            value={form.rate}
            onChange={(e) => setForm({ ...form, rate: +e.target.value })}
            className="rounded-xl h-11 mt-1"
          />
        </div>
        <div>
          <Label className="text-xs">Working radius (km)</Label>
          <Input
            type="number"
            min={1}
            max={100}
            value={form.working_radius_km}
            onChange={(e) => setForm({ ...form, working_radius_km: +e.target.value })}
            className="rounded-xl h-11 mt-1"
          />
        </div>
      </div>

      <div>
        <Label className="text-xs">About your service ({form.bio.length}/400)</Label>
        <Textarea
          rows={4}
          maxLength={400}
          value={form.bio}
          onChange={(e) => setForm({ ...form, bio: e.target.value })}
          className="rounded-xl mt-1"
        />
      </div>

      {/* ID re-upload */}
      <div className="rounded-xl border border-border bg-secondary/40 p-4 space-y-3">
        <div className="flex items-start gap-2">
          <ShieldAlert className="w-4 h-4 text-warning mt-0.5" />
          <div className="flex-1">
            <p className="text-sm font-semibold">Identity document</p>
            <p className="text-xs text-muted-foreground">
              Re-uploading your ID will mark your account as <strong>Verification Review Required</strong>{" "}
              and notify our admin team.
            </p>
          </div>
        </div>
        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <Label className="text-xs">ID type</Label>
            <select
              value={form.id_document_type ?? "aadhaar"}
              onChange={(e) =>
                setForm({ ...form, id_document_type: e.target.value as "aadhaar" | "voter" })
              }
              className="w-full rounded-xl h-11 mt-1 border border-input bg-transparent px-3 text-sm"
            >
              <option value="aadhaar">Aadhaar</option>
              <option value="voter">Voter ID</option>
            </select>
          </div>
          <div className="flex items-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => idRef.current?.click()}
              disabled={uploadingId}
              className="rounded-xl flex-1"
            >
              {uploadingId ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileImage className="w-4 h-4" />}
              {newIdPath ? "Replace document" : "Upload new document"}
            </Button>
            {newIdPath && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setNewIdPath(null)}
                className="rounded-xl"
              >
                <X className="w-4 h-4" />
              </Button>
            )}
            <input
              ref={idRef}
              type="file"
              accept="image/*,application/pdf"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) uploadId(f);
                e.target.value = "";
              }}
            />
          </div>
        </div>
        {newIdPath && (
          <p className="text-xs text-warning">
            New document attached. Save changes to submit for re-verification.
          </p>
        )}
      </div>

      <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2 border-t border-border">
        <Button
          type="button"
          variant="ghost"
          onClick={() => {
            setForm(pro);
            setNewIdPath(null);
          }}
          disabled={saving}
          className="rounded-xl"
        >
          Cancel
        </Button>
        <Button
          type="button"
          onClick={save}
          disabled={saving}
          className="rounded-xl bg-gradient-primary text-primary-foreground"
        >
          {saving && <Loader2 className="w-4 h-4 animate-spin" />}
          {idChanged ? "Save & request re-verification" : "Save changes"}
        </Button>
      </div>
    </div>
  );
}
