import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Star, Upload, X, ShieldCheck, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { type Booking, REVIEW_TAGS } from "@/lib/types";

export function ReviewModal({
  open,
  onOpenChange,
  booking,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  booking: Booking;
}) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [rating, setRating] = useState(5);
  const [hover, setHover] = useState(0);
  const [comment, setComment] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);

  const toggleTag = (t: string) =>
    setTags((p) => (p.includes(t) ? p.filter((x) => x !== t) : p.length < 5 ? [...p, t] : p));

  const onPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const list = Array.from(e.target.files ?? []).slice(0, 4 - files.length);
    setFiles((p) => [...p, ...list].slice(0, 4));
  };

  const submit = async () => {
    if (!user) return;
    if (comment.trim().length < 5) return toast.error("Please write a short review");
    setBusy(true);
    try {
      const photos: string[] = [];
      for (const f of files) {
        const path = `${user.id}/${booking.id}-${Date.now()}-${f.name}`;
        const { error: upErr } = await supabase.storage.from("review-photos").upload(path, f, {
          contentType: f.type,
          upsert: false,
        });
        if (upErr) throw upErr;
        const { data } = supabase.storage.from("review-photos").getPublicUrl(path);
        photos.push(data.publicUrl);
      }
      const { error } = await supabase.from("reviews").insert({
        booking_id: booking.id,
        customer_id: user.id,
        professional_id: booking.professional_id,
        rating,
        comment: comment.trim(),
        photos,
        tags,
      });
      if (error) throw error;
      toast.success("Thanks for your review!");
      qc.invalidateQueries({ queryKey: ["reviews"] });
      qc.invalidateQueries({ queryKey: ["my-review", booking.id] });
      qc.invalidateQueries({ queryKey: ["professionals"] });
      onOpenChange(false);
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
            <ShieldCheck className="w-4 h-4 text-primary" /> Verified review
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-5">
          <div className="rounded-lg bg-gradient-to-br from-primary/10 to-transparent border border-primary/20 p-4 text-center">
            <p className="text-xs text-muted-foreground">How was your service with</p>
            <p className="font-bold mt-1">{booking.professional?.name ?? "your pro"}?</p>
            <div className="flex justify-center gap-1 mt-3">
              {[1, 2, 3, 4, 5].map((n) => (
                <Button variant="ghost"
                  key={n}
                  type="button"
                  onMouseEnter={() => setHover(n)}
                  onMouseLeave={() => setHover(0)}
                  onClick={() => setRating(n)}
                  className="transition-transform hover:scale-110"
                >
                  <Star
                    className={`w-9 h-9 ${
                      (hover || rating) >= n
                        ? "fill-warning text-warning-foreground"
                        : "text-muted-foreground/40"
                    }`}
                  />
                </Button>
              ))}
            </div>
          </div>

          <div>
            <Label className="text-xs">Tag the experience</Label>
            <div className="flex flex-wrap gap-2 mt-2">
              {REVIEW_TAGS.map((t) => {
                const on = tags.includes(t);
                return (
                  <Button variant="ghost"
                    key={t}
                    type="button"
                    onClick={() => toggleTag(t)}
                    className={`text-xs font-semibold px-3 py-1.5 rounded-full border transition ${
                      on
                        ? "bg-primary text-primary-foreground border-primary shadow-soft"
                        : "border-border hover:border-primary/40 hover:bg-secondary"
                    }`}
                  >
                    {t}
                  </Button>
                );
              })}
            </div>
          </div>

          <div>
            <Label className="text-xs">Your review</Label>
            <Textarea
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Share details to help others…"
              rows={4}
              maxLength={1000}
              className="mt-1 rounded-lg"
            />
          </div>

          <div>
            <Label className="text-xs">Add photos (optional, up to 4)</Label>
            <div className="mt-2 grid grid-cols-4 gap-2">
              {files.map((f, i) => (
                <div key={i} className="relative aspect-square rounded-lg overflow-hidden border border-border">
                  <img src={URL.createObjectURL(f)} alt="" className="w-full h-full object-cover" />
                  <Button variant="ghost"
                    onClick={() => setFiles((p) => p.filter((_, x) => x !== i))}
                    className="absolute top-1 right-1 w-6 h-6 grid place-items-center bg-overlay text-foreground rounded-full"
                  >
                    <X className="w-3 h-3" />
                  </Button>
                </div>
              ))}
              {files.length < 4 && (
                <label className="aspect-square rounded-lg border-2 border-dashed border-border grid place-items-center cursor-pointer hover:bg-secondary">
                  <Upload className="w-4 h-4 text-muted-foreground" />
                  <input type="file" accept="image/*" multiple className="hidden" onChange={onPick} />
                </label>
              )}
            </div>
          </div>

          <Button
            onClick={submit}
            disabled={busy}
            className="w-full h-12 rounded-lg bg-primary text-primary-foreground"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
            Submit verified review
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
