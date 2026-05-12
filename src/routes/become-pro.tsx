import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { CATEGORIES, useProfessionals, uid } from "@/lib/store";
import { Check, Star, MapPin, Camera } from "lucide-react";
import { toast } from "sonner";
import { Footer } from "@/components/Footer";

export const Route = createFileRoute("/become-pro")({ component: BecomePro });

const STEPS = ["Profile", "Expertise", "Bio & Photo"];

function BecomePro() {
  const [, setPros] = useProfessionals();
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [form, setForm] = useState({
    name: "",
    category: "cleaning",
    city: "",
    phone: "",
    experience: 1,
    rate: 499,
    bio: "",
    skills: [] as string[],
    photo: "https://i.pravatar.cc/300?img=68",
  });

  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) =>
    setForm((f) => ({ ...f, [k]: v }));

  const skillsBank = ["Punctual", "Friendly", "Trained", "Insured", "Eco-friendly", "5+ years"];
  const toggleSkill = (s: string) =>
    set("skills", form.skills.includes(s) ? form.skills.filter((x) => x !== s) : [...form.skills, s]);

  const valid = (() => {
    if (step === 0) return form.name && form.city && form.phone;
    if (step === 1) return form.category && form.experience > 0 && form.rate > 0;
    return form.bio.length >= 20;
  })();

  const submit = () => {
    setPros((prev) => [
      {
        id: uid(),
        ...form,
        rating: 5.0,
        reviews: 0,
        available: true,
      },
      ...prev,
    ]);
    toast.success("You're live on ProService 🎉");
    navigate({ to: "/services" });
  };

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

        <div className="grid md:grid-cols-[1fr_360px] gap-8">
          {/* Form */}
          <div className="rounded-3xl bg-card border border-border shadow-soft p-6 md:p-8">
            {/* Stepper */}
            <div className="flex items-center gap-2 mb-8">
              {STEPS.map((s, i) => (
                <div key={s} className="flex items-center gap-2 flex-1">
                  <div
                    className={`w-8 h-8 grid place-items-center rounded-full text-xs font-bold transition ${
                      i <= step
                        ? "bg-gradient-primary text-primary-foreground"
                        : "bg-secondary text-muted-foreground"
                    }`}
                  >
                    {i < step ? <Check className="w-4 h-4" /> : i + 1}
                  </div>
                  <span className={`text-xs font-medium ${i <= step ? "text-foreground" : "text-muted-foreground"}`}>
                    {s}
                  </span>
                  {i < STEPS.length - 1 && <div className={`flex-1 h-0.5 ${i < step ? "bg-primary" : "bg-border"}`} />}
                </div>
              ))}
            </div>

            {step === 0 && (
              <div className="space-y-4 animate-[fade-up_0.3s_ease-out]">
                <div>
                  <Label className="text-xs">Full name</Label>
                  <Input value={form.name} onChange={(e) => set("name", e.target.value)} className="rounded-xl h-11 mt-1" placeholder="Jane Doe" />
                </div>
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <Label className="text-xs">City</Label>
                    <Input value={form.city} onChange={(e) => set("city", e.target.value)} className="rounded-xl h-11 mt-1" placeholder="Mumbai" />
                  </div>
                  <div>
                    <Label className="text-xs">Phone</Label>
                    <Input value={form.phone} onChange={(e) => set("phone", e.target.value)} className="rounded-xl h-11 mt-1" placeholder="+91 …" />
                  </div>
                </div>
              </div>
            )}

            {step === 1 && (
              <div className="space-y-5 animate-[fade-up_0.3s_ease-out]">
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
              <div className="space-y-5 animate-[fade-up_0.3s_ease-out]">
                <div>
                  <Label className="text-xs">Profile photo URL</Label>
                  <div className="mt-1 flex items-center gap-3">
                    <img src={form.photo} className="w-16 h-16 rounded-2xl object-cover border border-border" />
                    <div className="flex-1 relative">
                      <Camera className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                      <Input value={form.photo} onChange={(e) => set("photo", e.target.value)} className="rounded-xl h-11 pl-9" />
                    </div>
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
                  disabled={!valid}
                  onClick={submit}
                  className="rounded-xl bg-gradient-primary text-primary-foreground shadow-soft hover:shadow-float"
                >
                  Publish profile
                </Button>
              )}
            </div>
          </div>

          {/* Live preview */}
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-3">Live preview</p>
            <div className="rounded-3xl bg-card border border-border shadow-soft overflow-hidden hover-lift">
              <div className="aspect-[4/3] bg-secondary">
                <img src={form.photo} className="w-full h-full object-cover" />
              </div>
              <div className="p-4">
                <h3 className="font-semibold">{form.name || "Your name"}</h3>
                <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                  <MapPin className="w-3 h-3" /> {form.city || "City"} · {form.experience}+ yrs
                </p>
                <div className="flex items-center gap-1 mt-2 text-sm">
                  <Star className="w-3.5 h-3.5 fill-warning text-warning" />
                  <span className="font-semibold">5.0</span>
                  <span className="text-muted-foreground text-xs">(new)</span>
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
