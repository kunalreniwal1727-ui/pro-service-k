import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { CATEGORIES } from "@/lib/types";
import { Check, Star, MapPin, Camera, Upload, ShieldCheck, Clock, AlertCircle } from "lucide-react";
import { toast } from "sonner";
import { Footer } from "@/components/Footer";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/client";
import { Link } from "@tanstack/react-router";

export const Route = createFileRoute("/become-pro")({ component: BecomePro });

const STEPS = ["Profile", "Expertise", "Bio & Photo"];

function BecomePro() {
  const { user, proStatus, proRejectedReason, refreshProfile } = useAuth();
  const navigate = useNavigate();
  const fileRef = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [form, setForm] = useState({
    name: "",
    category: "cleaning",
    city: "",
    phone: "",
    experience: 1,
    rate: 499,
    bio: "",
    skills: [] as string[],
    photo_url: "" as string,
  });

  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) =>
    setForm((f) => ({ ...f, [k]: v }));

  const skillsBank = ["Punctual", "Friendly", "Trained", "Insured", "Eco-friendly", "5+ years"];
  const toggleSkill = (s: string) =>
    set("skills", form.skills.includes(s) ? form.skills.filter((x) => x !== s) : [...form.skills, s]);

  const valid = (() => {
    if (step === 0) return form.name.length >= 2 && form.city && form.phone;
    if (step === 1) return form.category && form.experience > 0 && form.rate > 0;
    return form.bio.length >= 20;
  })();

  const onUpload = async (file: File) => {
    if (!user) return toast.error("Please sign in first");
    if (file.size > 5 * 1024 * 1024) return toast.error("Image must be under 5MB");
    setUploading(true);
    const ext = file.name.split(".").pop();
    const path = `${user.id}/${Date.now()}.${ext}`;
    const { error } = await supabase.storage.from("pros").upload(path, file, { upsert: true });
    if (error) { setUploading(false); return toast.error(error.message); }
    const { data } = supabase.storage.from("pros").getPublicUrl(path);
    set("photo_url", data.publicUrl);
    setUploading(false);
    toast.success("Photo uploaded");
  };

  const submit = async () => {
    if (!user) return toast.error("Please sign in to publish your profile");
    setSubmitting(true);
    const { error } = await supabase.from("professionals").upsert({
      user_id: user.id,
      name: form.name,
      category: form.category,
      city: form.city,
      phone: form.phone,
      experience: form.experience,
      rate: form.rate,
      bio: form.bio,
      skills: form.skills,
      photo_url: form.photo_url || null,
      available: true,
      verification_status: "pending",
      rejected_reason: null,
    }, { onConflict: "user_id" });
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
        <p className="text-muted-foreground mt-2">Create an account or sign in to publish your professional profile.</p>
      </section>
    );
  }

  if (proStatus === "pending" || proStatus === "resubmit" || proStatus === "approved") {
    const isApproved = proStatus === "approved";
    return (
      <>
        <section className="max-w-lg mx-auto px-6 py-20">
          <div className="rounded-3xl bg-card border border-border shadow-soft p-8 text-center">
            <div className={`w-16 h-16 mx-auto rounded-2xl grid place-items-center mb-4 ${
              isApproved ? "bg-success/10 text-success" : "bg-warning/15 text-warning"
            }`}>
              {isApproved ? <ShieldCheck className="w-7 h-7" /> : <Clock className="w-7 h-7" />}
            </div>
            <h1 className="text-2xl font-bold">
              {isApproved ? "You're a verified Pro" : "Application under review"}
            </h1>
            <p className="text-muted-foreground mt-2">
              {isApproved
                ? "Your professional profile is live. Manage bookings from your dashboard."
                : proStatus === "resubmit"
                ? proRejectedReason || "Our team needs additional information. Please check your notifications."
                : "Our team is reviewing your details. This usually takes up to 24 hours."}
            </p>
            <Link to="/dashboard" className="inline-flex mt-6 h-11 px-5 items-center rounded-xl bg-gradient-primary text-primary-foreground font-medium">
              Go to dashboard
            </Link>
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
                  <div className={`w-8 h-8 grid place-items-center rounded-full text-xs font-bold transition ${
                    i <= step ? "bg-gradient-primary text-primary-foreground" : "bg-secondary text-muted-foreground"
                  }`}>
                    {i < step ? <Check className="w-4 h-4" /> : i + 1}
                  </div>
                  <span className={`text-xs font-medium ${i <= step ? "text-foreground" : "text-muted-foreground"}`}>{s}</span>
                  {i < STEPS.length - 1 && <div className={`flex-1 h-0.5 ${i < step ? "bg-primary" : "bg-border"}`} />}
                </div>
              ))}
            </div>

            {step === 0 && (
              <div className="space-y-4">
                <div>
                  <Label className="text-xs">Full name</Label>
                  <Input value={form.name} onChange={(e) => set("name", e.target.value)} className="rounded-xl h-11 mt-1" placeholder="Jane Doe" maxLength={80} />
                </div>
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <Label className="text-xs">City</Label>
                    <Input value={form.city} onChange={(e) => set("city", e.target.value)} className="rounded-xl h-11 mt-1" placeholder="Mumbai" maxLength={60} />
                  </div>
                  <div>
                    <Label className="text-xs">Phone</Label>
                    <Input value={form.phone} onChange={(e) => set("phone", e.target.value)} className="rounded-xl h-11 mt-1" placeholder="+91 …" maxLength={20} />
                  </div>
                </div>
              </div>
            )}

            {step === 1 && (
              <div className="space-y-5">
                <div>
                  <Label className="text-xs">Category</Label>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {CATEGORIES.map((c) => (
                      <button key={c.id} type="button" onClick={() => set("category", c.id)}
                        className={`px-3 h-10 rounded-xl text-sm font-medium border transition flex items-center gap-1.5 ${
                          form.category === c.id ? "bg-foreground text-background border-foreground" : "border-border hover:bg-secondary"
                        }`}>
                        <span>{c.icon}</span> {c.name}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <Label className="text-xs">Years of experience</Label>
                    <Input type="number" min={1} value={form.experience} onChange={(e) => set("experience", +e.target.value)} className="rounded-xl h-11 mt-1" />
                  </div>
                  <div>
                    <Label className="text-xs">Hourly rate (₹)</Label>
                    <Input type="number" min={1} value={form.rate} onChange={(e) => set("rate", +e.target.value)} className="rounded-xl h-11 mt-1" />
                  </div>
                </div>
                <div>
                  <Label className="text-xs">Highlight skills</Label>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {skillsBank.map((s) => (
                      <button type="button" key={s} onClick={() => toggleSkill(s)}
                        className={`px-3 h-9 rounded-full text-xs font-medium border transition ${
                          form.skills.includes(s) ? "bg-primary text-primary-foreground border-primary" : "border-border hover:bg-secondary"
                        }`}>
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
                      <img src={form.photo_url} className="w-16 h-16 rounded-2xl object-cover border border-border" />
                    ) : (
                      <div className="w-16 h-16 rounded-2xl bg-secondary grid place-items-center text-muted-foreground">
                        <Camera className="w-5 h-5" />
                      </div>
                    )}
                    <Button type="button" variant="outline" disabled={uploading} onClick={() => fileRef.current?.click()} className="rounded-xl">
                      <Upload className="w-4 h-4" /> {uploading ? "Uploading…" : "Upload photo"}
                    </Button>
                    <input ref={fileRef} type="file" accept="image/*" hidden
                      onChange={(e) => { const f = e.target.files?.[0]; if (f) onUpload(f); }} />
                  </div>
                </div>
                <div>
                  <Label className="text-xs">Short bio ({form.bio.length}/200)</Label>
                  <Textarea rows={4} maxLength={200} value={form.bio} onChange={(e) => set("bio", e.target.value)} placeholder="Tell customers what makes you great…" className="rounded-xl mt-1" />
                  <p className="text-[11px] text-muted-foreground mt-1">Min 20 characters</p>
                </div>
              </div>
            )}

            <div className="flex justify-between mt-8">
              <Button variant="outline" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0} className="rounded-xl">
                Back
              </Button>
              {step < STEPS.length - 1 ? (
                <Button disabled={!valid} onClick={() => setStep((s) => s + 1)} className="rounded-xl bg-gradient-primary text-primary-foreground">
                  Continue
                </Button>
              ) : (
                <Button disabled={!valid || submitting} onClick={submit} className="rounded-xl bg-gradient-primary text-primary-foreground shadow-soft hover:shadow-float">
                  {submitting ? "Publishing…" : "Publish profile"}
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
                  ₹{form.rate}<span className="text-xs text-muted-foreground font-normal">/hr</span>
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>
      <Footer />
    </>
  );
}
