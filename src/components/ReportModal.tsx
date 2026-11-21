import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { AlertTriangle, Upload, X, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { DISPUTE_CATEGORIES, type DisputeCategory } from "@/lib/types";

export function ReportModal({
  open,
  onOpenChange,
  bookingId,
  reportedUserId,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  bookingId?: string | null;
  reportedUserId?: string | null;
}) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [category, setCategory] = useState<DisputeCategory>("poor_quality");
  const [description, setDescription] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);

  const onPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const list = Array.from(e.target.files ?? []).slice(0, 5 - files.length);
    setFiles((p) => [...p, ...list].slice(0, 5));
  };

  const submit = async () => {
    if (!user) return toast.error("Please sign in");
    if (description.trim().length < 10)
      return toast.error("Please describe the issue (min 10 characters)");
    setBusy(true);
    try {
      const evidence: string[] = [];
      for (const f of files) {
        const path = `${user.id}/${Date.now()}-${f.name}`;
        const { error: up } = await supabase.storage
          .from("dispute-evidence")
          .upload(path, f, { contentType: f.type });
        if (up) throw up;
        evidence.push(path);
      }
      const { data: dispute, error } = await supabase
        .from("disputes")
        .insert({
          booking_id: bookingId ?? null,
          reporter_id: user.id,
          reported_user_id: reportedUserId ?? null,
          category,
          description: description.trim(),
          evidence_urls: evidence,
        })
        .select()
        .single();
      if (error) throw error;
      await supabase.from("dispute_timeline").insert({
        dispute_id: dispute.id,
        actor_id: user.id,
        action: "created",
        note: "Dispute submitted",
      });
      toast.success("Report submitted. Our team will review it shortly.");
      qc.invalidateQueries({ queryKey: ["disputes"] });
      onOpenChange(false);
      setDescription("");
      setFiles([]);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg rounded-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-destructive" /> Report an issue
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div>
            <Label className="text-xs">What happened?</Label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-2">
              {DISPUTE_CATEGORIES.map((c) => (
                <Button variant="ghost"
                  key={c.id}
                  type="button"
                  onClick={() => setCategory(c.id)}
                  className={`text-left text-sm px-3 py-2.5 rounded-lg border transition ${
                    category === c.id
                      ? "border-destructive bg-destructive/5 font-semibold"
                      : "border-border hover:bg-secondary"
                  }`}
                >
                  {c.label}
                </Button>
              ))}
            </div>
          </div>

          <div>
            <Label className="text-xs">Describe the issue</Label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={5}
              maxLength={2000}
              placeholder="Provide as much detail as possible…"
              className="mt-1 rounded-lg"
            />
          </div>

          <div>
            <Label className="text-xs">Evidence (optional, up to 5 files)</Label>
            <div className="mt-2 grid grid-cols-5 gap-2">
              {files.map((f, i) => (
                <div key={i} className="relative aspect-square rounded-lg overflow-hidden border border-border bg-muted">
                  {f.type.startsWith("image/") ? (
                    <img src={URL.createObjectURL(f)} alt="" className="w-full h-full object-cover" />
                  ) : (
                    <div className="grid place-items-center w-full h-full text-[10px] p-1 text-center break-all">
                      {f.name}
                    </div>
                  )}
                  <Button variant="ghost"
                    onClick={() => setFiles((p) => p.filter((_, x) => x !== i))}
                    className="absolute top-1 right-1 w-5 h-5 grid place-items-center bg-overlay text-foreground rounded-full"
                  >
                    <X className="w-3 h-3" />
                  </Button>
                </div>
              ))}
              {files.length < 5 && (
                <label className="aspect-square rounded-lg border-2 border-dashed border-border grid place-items-center cursor-pointer hover:bg-secondary">
                  <Upload className="w-4 h-4 text-muted-foreground" />
                  <input type="file" accept="image/*,video/*" multiple className="hidden" onChange={onPick} />
                </label>
              )}
            </div>
          </div>

          <Button
            onClick={submit}
            disabled={busy}
            className="w-full h-12 rounded-lg bg-destructive text-destructive-foreground hover:bg-destructive/90"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <AlertTriangle className="w-4 h-4" />}
            Submit report
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
