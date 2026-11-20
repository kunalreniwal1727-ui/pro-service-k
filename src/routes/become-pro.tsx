import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { CATEGORIES } from "@/lib/types";
import {
  Check,
  Star,
  MapPin,
  Camera,
  Upload,
  ShieldCheck,
  Clock,
  AlertCircle,
  FileImage,
  X,
  Lock,
  LifeBuoy,
} from "lucide-react";
import { toast } from "sonner";
import { Footer } from "@/components/Footer";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/become-pro")({
  component: BecomePro,
  head: () => ({
    meta: [
      { title: "Become a Professional | ProService" },
      { name: "description", content: "Create a professional profile, submit identity verification, and connect with customers through ProService." },
      { property: "og:title", content: "Become a Professional | ProService" },
      { property: "og:description", content: "Create a professional profile, submit identity verification, and connect with customers through ProService." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

const STEPS = ["Basic info", "Expertise", "Profile", "Identity"];
type IdType = "aadhaar" | "voter";

function BecomePro() {
  const { user, proStatus, proRejectedReason, refreshProfile } = useAuth();
  const navigate = useNavigate();
  const fileRef = useRef<HTMLInputElement>(null);
  const idRef = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [idUploading, setIdUploading] = useState(false);
  const [idPreview, setIdPreview] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [form, setForm] = useState({
    name: "",
    category: "cleaning",
    city: "",
    address: "",
    phone: "",
    experience: 1,
    rate: 499,
    working_radius_km: 10,
    bio: "",
    skills: [] as string[],
    photo_url: "",
    id_document_type: "aadhaar" as IdType,
    id_document_path: "", // storage path (private)
  });

  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) =>
    setForm((f) => ({ ...f, [k]: v }));

  const skillsBank = ["Punctual", "Friendly", "Trained", "Insured", "Eco-friendly", "5+ years"];
  const toggleSkill = (s: string) =>
    set("skills", form.skills.includes(s) ? form.skills.filter((x) => x !== s) : [...form.skills, s]);

  const valid = (() => {
    if (step === 0) return form.name.length >= 2 && form.city && form.phone && form.address.length >= 5;
    if (step === 1) return form.category && form.experience > 0 && form.rate > 0 && form.working_radius_km > 0;
    if (step === 2) return form.bio.length >= 20;
    return !!form.id_document_path && !!form.id_document_type;
  })();

  const onUpload = async (file: File) => {
    if (!user) return toast.error("Please sign in first");
    if (file.size > 5 * 1024 * 1024) return toast.error("Image must be under 5MB");
    setUploading(true);
    const ext = file.name.split(".").pop();
    const path = `${user.id}/${Date.now()}.${ext}`;
    const { error } = await supabase.storage.from("pros").upload(path, file, { upsert: true });
    if (error) {
      setUploading(false);
      return toast.error(error.message);
    }
    const { data } = supabase.storage.from("pros").getPublicUrl(path);
    set("photo_url", data.publicUrl);
    setUploading(false);
    toast.success("Photo uploaded");
  };

  const onIdUpload = async (file: File) => {
    if (!user) return toast.error("Please sign in first");
    if (!file.type.startsWith("image/") && file.type !== "application/pdf") {
      return toast.error("Upload an image (JPG/PNG) or PDF");
    }
    if (file.size > 8 * 1024 * 1024) return toast.error("File must be under 8MB");
    setIdUploading(true);
    const ext = file.name.split(".").pop();
    const path = `${user.id}/id-${Date.now()}.${ext}`;
    const { error } = await supabase.storage.from("documents").upload(path, file, { upsert: true });
    if (error) {
      setIdUploading(false);
      return toast.error(error.message);
    }
    set("id_document_path", path);
    if (file.type.startsWith("image/")) {
      const reader = new FileReader();
      reader.onload = () => setIdPreview(reader.result as string);
      reader.readAsDataURL(file);
    } else {
      setIdPreview(null);
    }
    setIdUploading(false);
    toast.success("Document uploaded securely");
  };

  const removeId = async () => {
    if (form.id_document_path) {
      await supabase.storage.from("documents").remove([form.id_document_path]);
    }
    set("id_document_path", "");
    setIdPreview(null);
  };

  const submit = async () => {
    if (!user) return toast.error("Please sign in to publish your profile");
    if (!form.id_document_path) {
      setStep(3);
      return toast.error("Verification document is required.");
    }
    setSubmitting(true);
    const { error } = await supabase.from("professionals").upsert(
      {
        user_id: user.id,
        name: form.name,
        category: form.category,
        city: form.city,
        address: form.address,
        phone: form.phone,
        experience: form.experience,
        rate: form.rate,
        working_radius_km: form.working_radius_km,
        bio: form.bio,
        skills: form.skills,
        photo_url: form.photo_url || null,
        id_document_url: form.id_document_path,
        id_document_type: form.id_document_type,
        available: true,
        verification_status: "pending",
        rejected_reason: null,
      },
      { onConflict: "user_id" },
    );
    setSubmitting(false);
    if (error) return toast.error(error.message);
    await refreshProfile();
    toast.success("Application submitted — awaiting verification");
    navigate({ to: "/dashboard" });
  };

  if (!user) {
    return (
      <section className="max-w-md mx-auto px-6 py-24 text-center">
        <h1 className="text-2xl font-bold">Sign in to become a pro</h1>
        <p className="text-muted-foreground mt-2">
          Create an account or sign in to publish your professional profile.
        </p>
      </section>
    );
  }

  if (proStatus === "pending" || proStatus === "resubmit" || proStatus === "approved") {
    const isApproved = proStatus === "approved";
    return (
      <>
        <section className="max-w-lg mx-auto px-6 py-20">
          <div className="rounded-3xl bg-card border border-border shadow-soft p-8 text-center">
            <div
              className={`w-16 h-16 mx-auto rounded-2xl grid place-items-center mb-4 ${
                isApproved ? "bg-success/10 text-success" : "bg-warning/15 text-warning"
              }`}
            >
              {isApproved ? <ShieldCheck className="w-7 h-7" /> : <Clock className="w-7 h-7 animate-pulse" />}
            </div>
            <h1 className="text-2xl font-bold">
              {isApproved ? "You're a verified Pro" : "Verification in progress"}
            </h1>
            {!isApproved && (
              <span className="inline-block mt-3 text-[11px] font-semibold uppercase tracking-wider px-2.5 py-1 rounded-full bg-warning/15 text-warning border border-warning/30">
                Pending verification
              </span>
            )}
            <p className="text-muted-foreground mt-3 leading-relaxed">
              {isApproved
                ? "Your professional profile is live. Manage bookings from your dashboard."
                : proStatus === "resubmit"
                  ? proRejectedReason || "Our team needs additional information. Please check your notifications."
                  : "Your verification documents have been submitted successfully. Our team is reviewing your profile and identity documents. Verification usually takes 24–48 hours. You will be notified once your professional account is approved."}
            </p>
            <div className="flex gap-2 justify-center mt-6">
              <Link
                to="/dashboard"
                className="inline-flex h-11 px-5 items-center rounded-xl bg-gradient-primary text-primary-foreground font-medium"
              >
                Go to dashboard
              </Link>
              <a
                href="mailto:support@proservice.app"
                className="inline-flex h-11 px-4 items-center gap-1.5 rounded-xl border border-border text-sm font-medium hover:bg-secondary"
              >
                <LifeBuoy className="w-4 h-4" /> Support
              </a>
            </div>
            <p className="text-xs text-muted-foreground mt-4">
              Only one professional profile is allowed per account.
            </p>
          </div>
        </section>
        <Footer />
      </>
    );
  }

  const isReapply = proStatus === "rejected";

  return (
    <>
      <section className="max-w-5xl mx-auto px-6">
        <div className="text-center mb-10">
          <span className="inline-block text-xs font-bold uppercase tracking-wider text-primary bg-primary/10 px-3 py-1 rounded-full">
            For Professionals
          </span>
          <h1 className="mt-3 text-3xl md:text-4xl font-extrabold tracking-tight">
            Grow your business with ProService
          </h1>
          <p className="text-muted-foreground mt-2 max-w-lg mx-auto">
            Get bookings every week. Build your rating. Earn more on your terms.
          </p>
        </div>

        {isReapply && (
          <div className="mb-6 rounded-2xl border border-destructive/30 bg-destructive/10 px-5 py-4 flex gap-3">
            <AlertCircle className="w-5 h-5 text-destructive flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-destructive">Previous application was rejected</p>
              <p className="text-sm text-muted-foreground mt-1">
                {proRejectedReason || "Please review your details and resubmit."}
              </p>
            </div>
          </div>
        )}

        <div className="grid md:grid-cols-[1fr_360px] gap-8">
          <div className="rounded-3xl bg-card border border-border shadow-soft p-6 md:p-8">
            <div className="flex items-center gap-2 mb-8">
              {STEPS.map((s, i) => (
                <div key={s} className="flex items-center gap-2 flex-1">
                  <div
                    className={`w-8 h-8 grid place-items-center rounded-full text-xs font-bold transition ${
                      i <= step ? "bg-gradient-primary text-primary-foreground" : "bg-secondary text-muted-foreground"
                    }`}
                  >
                    {i < step ? <Check className="w-4 h-4" /> : i + 1}
                  </div>
                  <span
                    className={`text-xs font-medium hidden sm:inline ${
                      i <= step ? "text-foreground" : "text-muted-foreground"
                    }`}
                  >
                    {s}
                  </span>
                  {i < STEPS.length - 1 && (
                    <div className={`flex-1 h-0.5 ${i < step ? "bg-primary" : "bg-border"}`} />
                  )}
                </div>
              ))}
            </div>

            {step === 0 && (
              <div className="space-y-4">
                <div>
                  <Label className="text-xs">Full name</Label>
                  <Input
                    value={form.name}
                    onChange={(e) => set("name", e.target.value)}
                    className="rounded-xl h-11 mt-1"
                    placeholder="Jane Doe"
                    maxLength={80}
                  />
                </div>
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <Label className="text-xs">City</Label>
                    <Input
                      value={form.city}
                      onChange={(e) => set("city", e.target.value)}
                      className="rounded-xl h-11 mt-1"
                      placeholder="Mumbai"
                      maxLength={60}
                    />
                  </div>
                  <div>
                    <Label className="text-xs">Phone</Label>
                    <Input
                      value={form.phone}
                      onChange={(e) => set("phone", e.target.value)}
                      className="rounded-xl h-11 mt-1"
                      placeholder="+91 …"
                      maxLength={20}
                    />
                  </div>
                </div>
                <div>
                  <Label className="text-xs">Address</Label>
                  <Textarea
                    rows={2}
                    value={form.address}
                    onChange={(e) => set("address", e.target.value)}
                    className="rounded-xl mt-1"
                    placeholder="House / street / area"
                    maxLength={200}
                  />
                </div>
              </div>
            )}

            {step === 1 && (
              <div className="space-y-5">
                <div>
                  <Label className="text-xs">Category</Label>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {CATEGORIES.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => set("category", c.id)}
                        className={`px-3 h-10 rounded-xl text-sm font-medium border transition flex items-center gap-1.5 ${
                          form.category === c.id
                            ? "bg-foreground text-background border-foreground"
                            : "border-border hover:bg-secondary"
                        }`}
                      >
                        <span>{c.icon}</span> {c.name}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid sm:grid-cols-3 gap-3">
                  <div>
                    <Label className="text-xs">Experience (yrs)</Label>
                    <Input
                      type="number"
                      min={1}
                      value={form.experience}
                      onChange={(e) => set("experience", +e.target.value)}
                      className="rounded-xl h-11 mt-1"
                    />
                  </div>
                  <div>
                    <Label className="text-xs">Hourly rate (₹)</Label>
                    <Input
                      type="number"
                      min={1}
                      value={form.rate}
                      onChange={(e) => set("rate", +e.target.value)}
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
                      onChange={(e) => set("working_radius_km", +e.target.value)}
                      className="rounded-xl h-11 mt-1"
                    />
                  </div>
                </div>
                <div>
                  <Label className="text-xs">Highlight skills</Label>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {skillsBank.map((s) => (
                      <button
                        type="button"
                        key={s}
                        onClick={() => toggleSkill(s)}
                        className={`px-3 h-9 rounded-full text-xs font-medium border transition ${
                          form.skills.includes(s)
                            ? "bg-primary text-primary-foreground border-primary"
                            : "border-border hover:bg-secondary"
                        }`}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-5">
                <div>
                  <Label className="text-xs">Profile photo</Label>
                  <div className="mt-1 flex items-center gap-3">
                    {form.photo_url ? (
                      <img
                        src={form.photo_url}
                        className="w-16 h-16 rounded-2xl object-cover border border-border"
                      />
                    ) : (
                      <div className="w-16 h-16 rounded-2xl bg-secondary grid place-items-center text-muted-foreground">
                        <Camera className="w-5 h-5" />
                      </div>
                    )}
                    <Button
                      type="button"
                      variant="outline"
                      disabled={uploading}
                      onClick={() => fileRef.current?.click()}
                      className="rounded-xl"
                    >
                      <Upload className="w-4 h-4" /> {uploading ? "Uploading…" : "Upload photo"}
                    </Button>
                    <input
                      ref={fileRef}
                      type="file"
                      accept="image/*"
                      hidden
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) onUpload(f);
                      }}
                    />
                  </div>
                </div>
                <div>
                  <Label className="text-xs">Short bio ({form.bio.length}/200)</Label>
                  <Textarea
                    rows={4}
                    maxLength={200}
                    value={form.bio}
                    onChange={(e) => set("bio", e.target.value)}
                    placeholder="Tell customers what makes you great…"
                    className="rounded-xl mt-1"
                  />
                  <p className="text-[11px] text-muted-foreground mt-1">Min 20 characters</p>
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="space-y-5">
                <div className="rounded-2xl border border-primary/20 bg-gradient-to-br from-primary/5 to-transparent p-5">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-primary/15 text-primary grid place-items-center flex-shrink-0">
                      <ShieldCheck className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="font-semibold">Upload Verification Document</h3>
                      <p className="text-sm text-muted-foreground mt-1">
                        To keep ProService safe and trusted, we verify every professional before approval.
                      </p>
                      <p className="text-[11px] text-muted-foreground mt-2 flex items-center gap-1.5">
                        <Lock className="w-3 h-3" /> Encrypted & visible only to our verification team.
                      </p>
                    </div>
                  </div>
                </div>

                <div>
                  <Label className="text-xs">Document type</Label>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    {(
                      [
                        { id: "aadhaar", name: "Aadhaar Card" },
                        { id: "voter", name: "Voter ID" },
                      ] as const
                    ).map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => set("id_document_type", d.id)}
                        className={`h-12 rounded-xl text-sm font-medium border transition ${
                          form.id_document_type === d.id
                            ? "bg-foreground text-background border-foreground"
                            : "border-border hover:bg-secondary"
                        }`}
                      >
                        {d.name}
                      </button>
                    ))}
                  </div>
                </div>

                {form.id_document_path ? (
                  <div className="rounded-2xl border border-success/30 bg-success/5 p-4">
                    <div className="flex items-start gap-3">
                      {idPreview ? (
                        <img
                          src={idPreview}
                          alt="ID preview"
                          className="w-24 h-24 object-cover rounded-lg border border-border"
                        />
                      ) : (
                        <div className="w-24 h-24 rounded-lg bg-secondary grid place-items-center">
                          <FileImage className="w-6 h-6 text-muted-foreground" />
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold text-sm flex items-center gap-1.5">
                          <Check className="w-4 h-4 text-success" /> Document uploaded
                        </p>
                        <p className="text-xs text-muted-foreground mt-1 truncate">
                          {form.id_document_path.split("/").pop()}
                        </p>
                        <button
                          type="button"
                          onClick={removeId}
                          className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-destructive hover:underline"
                        >
                          <X className="w-3 h-3" /> Remove & re-upload
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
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
                      if (f) onIdUpload(f);
                    }}
                    onClick={() => idRef.current?.click()}
                    className={`cursor-pointer rounded-2xl border-2 border-dashed p-8 text-center transition ${
                      dragOver ? "border-primary bg-primary/5" : "border-border hover:border-primary/50 hover:bg-secondary/50"
                    }`}
                  >
                    <div className="w-12 h-12 mx-auto rounded-2xl bg-primary/10 text-primary grid place-items-center mb-3">
                      <Upload className="w-5 h-5" />
                    </div>
                    <p className="font-medium text-sm">
                      {idUploading ? "Uploading securely…" : "Drag & drop or tap to upload"}
                    </p>
                    <p className="text-xs text-muted-foreground mt-1">
                      JPG, PNG or PDF · Max 8MB
                    </p>
                    <input
                      ref={idRef}
                      type="file"
                      accept="image/*,application/pdf"
                      capture="environment"
                      hidden
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) onIdUpload(f);
                      }}
                    />
                  </div>
                )}

                <p className="text-[11px] text-muted-foreground">
                  By submitting, you confirm that the uploaded document is genuine and belongs to you.
                  Profiles go live only after manual admin approval.
                </p>
              </div>
            )}

            <div className="flex justify-between mt-8">
              <Button
                variant="outline"
                onClick={() => setStep((s) => Math.max(0, s - 1))}
                disabled={step === 0}
                className="rounded-xl"
              >
                Back
              </Button>
              {step < STEPS.length - 1 ? (
                <Button
                  disabled={!valid}
                  onClick={() => setStep((s) => s + 1)}
                  className="rounded-xl bg-gradient-primary text-primary-foreground"
                >
                  Continue
                </Button>
              ) : (
                <Button
                  disabled={!valid || submitting}
                  onClick={submit}
                  className="rounded-xl bg-gradient-primary text-primary-foreground shadow-soft hover:shadow-float"
                >
                  {submitting ? "Submitting…" : "Submit for verification"}
                </Button>
              )}
            </div>
          </div>

          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-3">Live preview</p>
            <div className="rounded-3xl bg-card border border-border shadow-soft overflow-hidden hover-lift">
              <div className="aspect-[4/3] bg-secondary">
                {form.photo_url ? (
                  <img src={form.photo_url} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full grid place-items-center bg-gradient-soft">
                    <div className="w-20 h-20 rounded-full bg-gradient-primary text-primary-foreground grid place-items-center text-3xl font-bold">
                      {(form.name || "?").charAt(0).toUpperCase()}
                    </div>
                  </div>
                )}
              </div>
              <div className="p-4">
                <h3 className="font-semibold">{form.name || "Your name"}</h3>
                <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                  <MapPin className="w-3 h-3" /> {form.city || "City"} · {form.experience}+ yrs
                </p>
                <div className="flex items-center gap-1 mt-2 text-sm">
                  <Star className="w-3.5 h-3.5 fill-warning text-warning" />
                  <span className="font-semibold">New</span>
                </div>
                <p className="text-xs text-muted-foreground mt-2 line-clamp-3 min-h-[3rem]">
                  {form.bio || "Your bio will appear here…"}
                </p>
                <p className="mt-3 text-lg font-bold text-primary">
                  ₹{form.rate}
                  <span className="text-xs text-muted-foreground font-normal">/hr</span>
                </p>
              </div>
            </div>
            <div className="mt-4 rounded-2xl border border-border bg-card/50 p-4 text-xs text-muted-foreground space-y-2">
              <p className="flex items-center gap-2 text-foreground font-medium">
                <ShieldCheck className="w-4 h-4 text-primary" /> Trusted verification
              </p>
              <p>Government ID + manual review keeps the platform safe for every customer.</p>
            </div>
          </div>
        </div>
      </section>
      <Footer />
    </>
  );
}
