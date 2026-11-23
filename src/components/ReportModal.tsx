import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Loader2, Upload, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { submitBookingSupportCase, supportCaseReference } from "@/lib/booking-support";
import { DISPUTE_CATEGORIES, type DisputeCategory } from "@/lib/types";
import { toast } from "sonner";

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

export function ReportModal({
  open,
  onOpenChange,
  bookingId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bookingId?: string | null;
  reportedUserId?: string | null;
}) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [category, setCategory] = useState<DisputeCategory>("poor_quality");
  const [description, setDescription] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [caseReference, setCaseReference] = useState<string | null>(null);
  const requestId = useRef<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) return;
    setCategory("poor_quality");
    setDescription("");
    setFiles([]);
    setCaseReference(null);
    requestId.current = null;
  }, [open]);

  const onPick = (event: ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(event.currentTarget.files ?? []);
    const valid: File[] = [];
    for (const file of selected) {
      if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
        toast.error(`${file.name}: use a JPG, PNG, or WebP photo.`);
      } else if (file.size > MAX_PHOTO_BYTES) {
        toast.error(`${file.name}: photos must be 5 MB or smaller.`);
      } else {
        valid.push(file);
      }
    }
    setFiles((current) => [...current, ...valid].slice(0, 5));
    if (inputRef.current) inputRef.current.value = "";
  };

  const submit = async () => {
    if (!user) return toast.error("Please sign in to contact booking support.");
    if (!bookingId) return toast.error("This support request needs a booking reference.");
    if (description.trim().length < 10) return toast.error("Please describe the issue in at least 10 characters.");
    if (description.trim().length > 2000) return toast.error("The description is limited to 2,000 characters.");

    setBusy(true);
    const requestKey = requestId.current ?? crypto.randomUUID();
    requestId.current = requestKey;
    const uploadedPaths: string[] = [];
    let submissionAttempted = false;
    try {
      for (const file of files) {
        const extension = file.type === "image/jpeg" ? "jpg" : file.type === "image/png" ? "png" : "webp";
        const path = `${user.id}/${requestKey}/${crypto.randomUUID()}.${extension}`;
        const { error } = await supabase.storage
          .from("dispute-evidence")
          .upload(path, file, { contentType: file.type, upsert: false });
        if (error) throw error;
        uploadedPaths.push(path);
      }
      submissionAttempted = true;
      const result = await submitBookingSupportCase({
        requestId: requestKey,
        bookingId,
        category,
        description: description.trim(),
        evidencePaths: uploadedPaths,
      });
      if (!result.created && uploadedPaths.length > 0) {
        await supabase.storage.from("dispute-evidence").remove(uploadedPaths);
      }
      setCaseReference(result.reference || supportCaseReference(result.id));
      void queryClient.invalidateQueries({ queryKey: ["disputes"] });
      void queryClient.invalidateQueries({ queryKey: ["notifications"] });
    } catch (error) {
      // A timed-out request may already have committed the case and attached these files.
      if (!submissionAttempted && uploadedPaths.length > 0) {
        await supabase.storage.from("dispute-evidence").remove(uploadedPaths);
      }
      toast.error(error instanceof Error ? error.message : "Your support case couldn’t be submitted. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {caseReference ? <CheckCircle2 className="h-5 w-5 text-success" /> : <AlertTriangle className="h-5 w-5 text-primary" />}
            {caseReference ? "Support case submitted" : "Get booking support"}
          </DialogTitle>
        </DialogHeader>
        {caseReference ? (
          <div className="space-y-4 border-y border-border py-5">
            <p className="text-sm">Your booking support case is recorded. The other booking party and support team have been notified.</p>
            <div className="border border-border bg-sage p-4">
              <p className="text-xs font-semibold text-muted-foreground">Case reference</p>
              <p className="mt-1 break-all font-mono text-sm font-bold">{caseReference}</p>
            </div>
            <p className="text-xs text-muted-foreground">Follow status changes and replies in your dashboard. Protection eligibility depends on the booking details and configured support period.</p>
            <Button className="w-full" onClick={() => onOpenChange(false)}>Done</Button>
          </div>
        ) : (
          <div className="space-y-5">
            <p className="text-sm text-muted-foreground">Share what happened with the support team. Reporting does not guarantee a refund or service outcome.</p>
            <div>
              <Label className="text-xs font-semibold">Issue category</Label>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {DISPUTE_CATEGORIES.map((item) => (
                  <Button
                    key={item.id}
                    type="button"
                    variant="outline"
                    aria-pressed={category === item.id}
                    onClick={() => setCategory(item.id)}
                    className={`h-auto min-h-10 justify-start whitespace-normal text-left text-xs ${category === item.id ? "border-primary bg-sage text-primary" : ""}`}
                  >
                    {item.label}
                  </Button>
                ))}
              </div>
            </div>
            <div>
              <Label htmlFor="support-description" className="text-xs font-semibold">What happened?</Label>
              <Textarea
                id="support-description"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                rows={5}
                minLength={10}
                maxLength={2000}
                placeholder="Describe the booking issue in your own words."
                className="mt-2"
              />
              <p className="mt-1 text-right text-[11px] text-muted-foreground">{description.length}/2,000</p>
            </div>
            <div>
              <Label className="text-xs font-semibold">Supporting photos (optional, up to 5)</Label>
              <div className="mt-2 space-y-2">
                {files.map((file, index) => (
                  <div key={`${file.name}-${index}`} className="flex items-center justify-between gap-3 border-b border-border py-2 text-xs">
                    <span className="min-w-0 truncate">{file.name} · {(file.size / 1024 / 1024).toFixed(1)} MB</span>
                    <Button type="button" variant="ghost" size="icon" aria-label={`Remove ${file.name}`} onClick={() => setFiles((current) => current.filter((_, fileIndex) => fileIndex !== index))}>
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
                {files.length < 5 && (
                  <Button type="button" variant="outline" onClick={() => inputRef.current?.click()} className="w-full">
                    <Upload className="h-4 w-4" /> Add photos
                  </Button>
                )}
                <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" onChange={onPick} />
              </div>
              <p className="mt-2 text-[11px] text-muted-foreground">Photos are private and available only to the person who submitted them and the platform support team.</p>
            </div>
            <Button onClick={submit} disabled={busy || !bookingId || description.trim().length < 10} className="w-full">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <AlertTriangle className="h-4 w-4" />}
              {busy ? "Submitting case…" : "Submit support case"}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}