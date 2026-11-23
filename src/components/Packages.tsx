import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { type ServicePackage, type PackageTier } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Plus, Save, Trash2, Crown, Sparkles, Package, Loader2 } from "lucide-react";
import { toast } from "sonner";

const TIERS: { id: PackageTier; label: string; Icon: typeof Package; tone: string }[] = [
  { id: "basic", label: "Basic", Icon: Package, tone: "from-muted/10 to-muted/0" },
  { id: "standard", label: "Standard", Icon: Sparkles, tone: "from-primary/15 to-primary/0" },
  { id: "premium", label: "Premium", Icon: Crown, tone: "from-warning/15 to-warning/0" },
];

export function usePackages(professionalId: string | undefined) {
  return useQuery({
    queryKey: ["packages", professionalId],
    enabled: !!professionalId,
    queryFn: async () => {
      if (!professionalId) return [];
      const { data, error } = await supabase
        .from("service_packages")
        .select("*")
        .eq("professional_id", professionalId)
        .order("price", { ascending: true });
      if (error) throw error;
      return (data ?? []) as ServicePackage[];
    },
  });
}

export function PackageManager({ professionalId }: { professionalId: string }) {
  const qc = useQueryClient();
  const { data: packages = [], isLoading } = usePackages(professionalId);

  if (isLoading) return <div className="h-40 rounded-lg bg-muted animate-pulse" />;

  return (
    <div className="space-y-4">
      <div className="grid md:grid-cols-3 gap-4">
        {TIERS.map((t) => {
          const existing = packages.find((p) => p.tier === t.id);
          return (
            <PackageEditor
              key={t.id}
              tier={t}
              pkg={existing}
              professionalId={professionalId}
              onChange={() => qc.invalidateQueries({ queryKey: ["packages", professionalId] })}
            />
          );
        })}
      </div>
    </div>
  );
}

function PackageEditor({
  tier,
  pkg,
  professionalId,
  onChange,
}: {
  tier: { id: PackageTier; label: string; Icon: typeof Package; tone: string };
  pkg: ServicePackage | undefined;
  professionalId: string;
  onChange: () => void;
}) {
  const [name, setName] = useState(pkg?.name ?? `${tier.label} Service`);
  const [price, setPrice] = useState<number>(pkg?.price ?? 499);
  const [duration, setDuration] = useState<number>(pkg?.duration_minutes ?? 60);
  const [description, setDescription] = useState(pkg?.description ?? "");
  const [includes, setIncludes] = useState((pkg?.includes ?? []).join("\n"));
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (pkg) {
      setName(pkg.name);
      setPrice(Number(pkg.price));
      setDuration(pkg.duration_minutes);
      setDescription(pkg.description ?? "");
      setIncludes(pkg.includes.join("\n"));
    }
  }, [pkg?.id]);

  const save = async () => {
    setBusy(true);
    const payload = {
      professional_id: professionalId,
      tier: tier.id,
      name: name.trim() || `${tier.label} Service`,
      price,
      duration_minutes: duration,
      description: description.trim(),
      includes: includes
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean),
      addons: [],
      is_active: true,
    };
    const { error } = pkg
      ? await supabase.from("service_packages").update(payload).eq("id", pkg.id)
      : await supabase.from("service_packages").insert(payload);
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success(`${tier.label} package saved`);
    onChange();
  };

  const remove = async () => {
    if (!pkg) return;
    if (!confirm("Delete this package?")) return;
    const { error } = await supabase.from("service_packages").delete().eq("id", pkg.id);
    if (error) return toast.error(error.message);
    toast.success("Package removed");
    onChange();
  };

  const Icon = tier.Icon;
  return (
    <div className={`rounded-lg border border-border bg-gradient-to-br ${tier.tone} p-5 space-y-3 shadow-soft`}>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="grid place-items-center w-8 h-8 rounded-lg bg-card border border-border">
            <Icon className="w-4 h-4" />
          </span>
          <p className="font-bold">{tier.label}</p>
        </div>
        {tier.id === "standard" && (
          <span className="text-[10px] font-bold uppercase bg-primary text-primary-foreground px-2 py-0.5 rounded-full">
            Recommended
          </span>
        )}
      </div>

      <div>
        <Label className="text-xs">Package name</Label>
        <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} className="h-10 rounded-lg mt-1" />
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <Label className="text-xs">Price ₹</Label>
          <Input
            type="number"
            min={0}
            value={price}
            onChange={(e) => setPrice(+e.target.value)}
            className="h-10 rounded-lg mt-1"
          />
        </div>
        <div>
          <Label className="text-xs">Minutes</Label>
          <Input
            type="number"
            min={15}
            value={duration}
            onChange={(e) => setDuration(+e.target.value)}
            className="h-10 rounded-lg mt-1"
          />
        </div>
      </div>

      <div>
        <Label className="text-xs">Description</Label>
        <Textarea
          rows={2}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={300}
          className="rounded-lg mt-1"
        />
      </div>

      <div>
        <Label className="text-xs">Included (one per line)</Label>
        <Textarea
          rows={3}
          value={includes}
          onChange={(e) => setIncludes(e.target.value)}
          placeholder={"1 Room\nBathroom\nKitchen"}
          className="rounded-lg mt-1 font-mono text-xs"
        />
      </div>

      <div className="flex gap-2">
        <Button onClick={save} disabled={busy} className="flex-1 h-10 rounded-lg bg-primary text-primary-foreground">
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : pkg ? <Save className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          {pkg ? "Save" : "Create"}
        </Button>
        {pkg && (
          <Button onClick={remove} variant="outline" className="h-10 rounded-lg border-destructive/40 text-destructive hover:bg-destructive/10">
            <Trash2 className="w-4 h-4" />
          </Button>
        )}
      </div>
    </div>
  );
}

export function PackageCards({
  packages,
  selectedId,
  onSelect,
}: {
  packages: ServicePackage[];
  selectedId?: string | null;
  onSelect: (p: ServicePackage) => void;
}) {
  if (packages.length === 0) return null;
  return (
    <div className="grid sm:grid-cols-3 gap-3">
      {packages.map((p) => {
        const tier = TIERS.find((t) => t.id === p.tier)!;
        const Icon = tier.Icon;
        const selected = selectedId === p.id;
        const recommended = p.tier === "standard";
        return (
          <Button variant="ghost"
            key={p.id}
            type="button"
            onClick={() => onSelect(p)}
            className={`text-left rounded-lg border p-4 transition-all relative ${
              selected
                ? "border-primary bg-primary/5 shadow-float scale-[1.02]"
                : "border-border bg-card hover:border-primary/40 hover:-translate-y-0.5 shadow-soft"
            }`}
          >
            {recommended && (
              <span className="absolute -top-2 left-4 text-[10px] font-bold uppercase bg-primary text-primary-foreground px-2 py-0.5 rounded-full">
                Recommended
              </span>
            )}
            <div className="flex items-center gap-2">
              <Icon className="w-4 h-4 text-primary" />
              <span className="text-xs font-bold uppercase tracking-normal">{tier.label}</span>
            </div>
            <p className="font-bold mt-1 truncate">{p.name}</p>
            <p className="text-2xl font-extrabold text-primary mt-2">
              ₹{Number(p.price).toLocaleString()}
            </p>
            <p className="text-[11px] text-muted-foreground">{p.duration_minutes} min</p>
            {p.includes.length > 0 && (
              <ul className="mt-3 space-y-1">
                {p.includes.slice(0, 4).map((i, idx) => (
                  <li key={idx} className="text-xs text-foreground/80 flex items-start gap-1.5">
                    <span className="text-primary mt-0.5">✓</span> {i}
                  </li>
                ))}
              </ul>
            )}
          </Button>
        );
      })}
    </div>
  );
}
