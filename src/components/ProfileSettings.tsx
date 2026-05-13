import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Camera, Upload, Trash2, Loader2 } from "lucide-react";
import { toast } from "sonner";

export function ProfileSettings() {
  const { user, profile, refreshProfile } = useAuth();
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [form, setForm] = useState({
    name: "",
    phone: "",
    city: "",
    address: "",
    bio: "",
    avatar_url: "" as string | null,
  });

  useEffect(() => {
    if (profile) {
      setForm({
        name: profile.name ?? "",
        phone: profile.phone ?? "",
        city: profile.city ?? "",
        address: profile.address ?? "",
        bio: profile.bio ?? "",
        avatar_url: profile.avatar_url ?? "",
      });
    }
  }, [profile]);

  const initial = {
    name: profile?.name ?? "",
    phone: profile?.phone ?? "",
    city: profile?.city ?? "",
    address: profile?.address ?? "",
    bio: profile?.bio ?? "",
    avatar_url: profile?.avatar_url ?? "",
  };
  const dirty = JSON.stringify(form) !== JSON.stringify(initial);

  const compress = (file: File) =>
    new Promise<Blob>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const max = 512;
          const scale = Math.min(1, max / Math.max(img.width, img.height));
          const w = Math.round(img.width * scale);
          const h = Math.round(img.height * scale);
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d");
          if (!ctx) return reject(new Error("no canvas ctx"));
          ctx.drawImage(img, 0, 0, w, h);
          canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("no blob"))), "image/jpeg", 0.85);
        };
        img.onerror = reject;
        img.src = reader.result as string;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });

  const onUpload = async (file: File) => {
    if (!user) return;
    if (!file.type.startsWith("image/")) return toast.error("Please choose an image");
    if (file.size > 8 * 1024 * 1024) return toast.error("Image must be under 8MB");
    setUploading(true);
    try {
      const blob = await compress(file).catch(() => file);
      const path = `${user.id}/avatar-${Date.now()}.jpg`;
      const { error } = await supabase.storage
        .from("avatars")
        .upload(path, blob, { upsert: true, contentType: "image/jpeg" });
      if (error) throw error;
      const { data } = supabase.storage.from("avatars").getPublicUrl(path);
      setForm((f) => ({ ...f, avatar_url: data.publicUrl }));
      toast.success("Photo ready — don't forget to save");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  const removePhoto = () => setForm((f) => ({ ...f, avatar_url: "" }));

  const save = async () => {
    if (!user) return;
    if (form.name.trim().length < 2) return toast.error("Name must be at least 2 characters");
    setSaving(true);
    const { error } = await supabase
      .from("profiles")
      .update({
        name: form.name.trim(),
        phone: form.phone.trim() || null,
        city: form.city.trim() || null,
        address: form.address.trim() || null,
        bio: form.bio.trim() || null,
        avatar_url: form.avatar_url || null,
      })
      .eq("id", user.id);
    setSaving(false);
    if (error) return toast.error(error.message);
    await refreshProfile();
    toast.success("Profile updated");
  };

  const cancel = () => setForm(initial);

  return (
    <div className="rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-soft space-y-6">
      <div>
        <h2 className="font-semibold text-base">Personal profile</h2>
        <p className="text-xs text-muted-foreground mt-0.5">
          Visible to professionals you book with.
        </p>
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          const f = e.dataTransfer.files?.[0];
          if (f) onUpload(f);
        }}
        className={`flex flex-col sm:flex-row items-center gap-4 p-4 rounded-xl border border-dashed transition ${
          dragOver ? "border-primary bg-primary/5" : "border-border bg-secondary/30"
        }`}
      >
        {form.avatar_url ? (
          <img
            src={form.avatar_url}
            alt="Profile"
            className="w-20 h-20 rounded-2xl object-cover border border-border"
          />
        ) : (
          <div className="w-20 h-20 rounded-2xl bg-secondary grid place-items-center text-muted-foreground">
            <Camera className="w-6 h-6" />
          </div>
        )}
        <div className="flex-1 text-center sm:text-left min-w-0">
          <p className="text-sm font-medium">Profile photo</p>
          <p className="text-xs text-muted-foreground">
            JPG or PNG, up to 8MB. Tap to choose, drag and drop, or use camera.
          </p>
          <div className="mt-3 flex flex-wrap gap-2 justify-center sm:justify-start">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => fileRef.current?.click()}
              disabled={uploading}
              className="rounded-xl"
            >
              {uploading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Upload className="w-4 h-4" />
              )}
              {form.avatar_url ? "Change" : "Upload"}
            </Button>
            {form.avatar_url && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={removePhoto}
                className="rounded-xl text-destructive hover:text-destructive"
              >
                <Trash2 className="w-4 h-4" /> Remove
              </Button>
            )}
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            capture="environment"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onUpload(f);
              e.target.value = "";
            }}
          />
        </div>
      </div>

      <div className="grid sm:grid-cols-2 gap-4">
        <div>
          <Label className="text-xs">Full name</Label>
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
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            className="rounded-xl h-11 mt-1"
            placeholder="+91 …"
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
          <Label className="text-xs">Email</Label>
          <Input value={user?.email ?? ""} disabled className="rounded-xl h-11 mt-1 opacity-60" />
        </div>
      </div>

      <div>
        <Label className="text-xs">Address</Label>
        <Textarea
          rows={2}
          value={form.address}
          onChange={(e) => setForm({ ...form, address: e.target.value })}
          className="rounded-xl mt-1"
          placeholder="House / street / area"
          maxLength={300}
        />
      </div>

      <div>
        <Label className="text-xs">About you ({form.bio.length}/300)</Label>
        <Textarea
          rows={3}
          maxLength={300}
          value={form.bio}
          onChange={(e) => setForm({ ...form, bio: e.target.value })}
          className="rounded-xl mt-1"
          placeholder="A short note for professionals about you."
        />
      </div>

      <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2 border-t border-border">
        <Button
          type="button"
          variant="ghost"
          onClick={cancel}
          disabled={!dirty || saving}
          className="rounded-xl"
        >
          Cancel
        </Button>
        <Button
          type="button"
          onClick={save}
          disabled={!dirty || saving}
          className="rounded-xl bg-gradient-primary text-primary-foreground"
        >
          {saving && <Loader2 className="w-4 h-4 animate-spin" />}
          Save changes
        </Button>
      </div>
    </div>
  );
}
