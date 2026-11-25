import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ImagePlus, Loader2, MessageCircle, Send, ShieldBan } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { canAccessBookingChat, type ConversationPreview, type Message } from "@/lib/types";

type ChatMessage = Message & { attachmentUrl: string | null };

export function BookingChat({
  open,
  onOpenChange,
  currentUserId,
  bookingId,
  conversationId: initialConversationId,
  counterpartId: initialCounterpartId,
  title = "Messages",
}: {
  open: boolean;
  onOpenChange: (value: boolean) => void;
  currentUserId: string;
  bookingId: string;
  conversationId?: string;
  counterpartId?: string;
  title?: string;
}) {
  const queryClient = useQueryClient();
  const [conversationId, setConversationId] = useState<string | null>(initialConversationId ?? null);
  const [counterpartId, setCounterpartId] = useState<string | null>(initialCounterpartId ?? null);
  const [body, setBody] = useState("");
  const [attachment, setAttachment] = useState<File | null>(null);
  const [sending, setSending] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [reportCategory, setReportCategory] = useState("other");
  const [reportDetails, setReportDetails] = useState("");
  const [blocked, setBlocked] = useState(false);

  useEffect(() => {
    if (!open || !currentUserId) return;
    let active = true;
    setConversationId(initialConversationId ?? null);
    setCounterpartId(initialCounterpartId ?? null);
    setBlocked(false);

    const resolveConversation = async () => {
      const { data: booking, error: bookingError } = await supabase
        .from("bookings")
        .select("status")
        .eq("id", bookingId)
        .maybeSingle();
      if (bookingError || !booking || !canAccessBookingChat(booking.status)) {
        if (active) {
          toast.message("Chat is unavailable for this booking status.");
          onOpenChange(false);
        }
        return;
      }
      let resolvedConversationId = initialConversationId ?? null;
      if (!resolvedConversationId) {
        const { data, error } = await supabase.rpc("create_or_get_conversation", {
          _booking_id: bookingId,
        });
        if (error) {
          if (active) toast.error(error.message);
          return;
        }
        const result = data && typeof data === "object" && !Array.isArray(data)
          ? data as Record<string, unknown>
          : {};
        resolvedConversationId = typeof result["conversation_id"] === "string" ? result["conversation_id"] : null;
      }
      if (!resolvedConversationId) {
        if (active) toast.error("This conversation couldn’t be opened.");
        return;
      }
      if (!active) return;
      setConversationId(resolvedConversationId);

      const { data: previews, error: previewError } = await supabase.rpc("get_my_conversations");
      if (previewError) {
        if (active) toast.error("Conversation details couldn’t be loaded.");
      } else {
        const preview = ((previews ?? []) as ConversationPreview[]).find((item) => item.conversation_id === resolvedConversationId);
        if (active && preview) setCounterpartId(preview.counterpart_id);
      }
      void queryClient.invalidateQueries({ queryKey: ["conversations", currentUserId] });
    };

    void resolveConversation();
    return () => { active = false; };
  }, [open, currentUserId, bookingId, initialConversationId, initialCounterpartId, onOpenChange, queryClient]);

  useEffect(() => {
    if (!open || !bookingId) return;
    let active = true;
    const channel = supabase
      .channel(`booking-chat-status-${bookingId}-${crypto.randomUUID()}`)
      .on("postgres_changes", {
        event: "UPDATE",
        schema: "public",
        table: "bookings",
        filter: `id=eq.${bookingId}`,
      }, (payload) => {
        const updatedBooking = payload.new as { status?: unknown };
        if (!active || canAccessBookingChat(updatedBooking.status)) return;
        if (conversationId) {
          void queryClient.removeQueries({ queryKey: ["conversation-messages", conversationId] });
        }
        void queryClient.invalidateQueries({ queryKey: ["conversations", currentUserId] });
        setConversationId(null);
        onOpenChange(false);
        toast.message("Chat closed because this booking is no longer eligible.");
      })
      .subscribe();
    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [open, bookingId, conversationId, currentUserId, onOpenChange, queryClient]);

  const messagesQuery = useQuery({
    queryKey: ["conversation-messages", conversationId],
    enabled: open && Boolean(conversationId),
    queryFn: async () => {
      if (!conversationId) return [];
      const { data, error } = await supabase
        .from("messages")
        .select("*")
        .eq("conversation_id", conversationId)
        .order("created_at", { ascending: true })
        .order("id", { ascending: true });
      if (error) throw error;
      return Promise.all((data ?? []).map(async (message): Promise<ChatMessage> => {
        let attachmentUrl: string | null = null;
        if (message.attachment_path) {
          const { data: link } = await supabase.storage.from("chat-attachments").createSignedUrl(message.attachment_path, 600);
          attachmentUrl = link?.signedUrl ?? null;
        }
        return { ...message, attachmentUrl };
      }));
    },
  });

  useEffect(() => {
    if (!open || !conversationId) return;
    const channel = supabase
      .channel(`conversation-${conversationId}-${crypto.randomUUID()}`)
      .on("postgres_changes", {
        event: "INSERT",
        schema: "public",
        table: "messages",
        filter: `conversation_id=eq.${conversationId}`,
      }, () => {
        void queryClient.invalidateQueries({ queryKey: ["conversation-messages", conversationId] });
        void queryClient.invalidateQueries({ queryKey: ["conversations", currentUserId] });
        void supabase.rpc("mark_conversation_read", { _conversation_id: conversationId });
      })
      .subscribe();
    void supabase.rpc("mark_conversation_read", { _conversation_id: conversationId });
    return () => { void supabase.removeChannel(channel); };
  }, [open, conversationId, currentUserId, queryClient]);

  const send = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!conversationId || sending || blocked || (!body.trim() && !attachment)) return;
    setSending(true);
    let uploadedPath: string | null = null;
    try {
      if (attachment) {
        if (attachment.size > 8 * 1024 * 1024 || !["image/jpeg", "image/png", "image/webp"].includes(attachment.type)) {
          toast.error("Choose a JPG, PNG, or WebP image under 8 MB.");
          return;
        }
        const extension = attachment.type === "image/png" ? "png" : attachment.type === "image/webp" ? "webp" : "jpg";
        uploadedPath = `${conversationId}/${currentUserId}/${crypto.randomUUID()}.${extension}`;
        const { error: uploadError } = await supabase.storage.from("chat-attachments").upload(uploadedPath, attachment, {
          contentType: attachment.type,
          upsert: false,
        });
        if (uploadError) throw uploadError;
      }
      const { error } = await supabase.from("messages").insert({
        conversation_id: conversationId,
        sender_id: currentUserId,
        body: body.trim(),
        attachment_path: uploadedPath,
      });
      if (error) throw error;
      setBody("");
      setAttachment(null);
      const fileInput = document.getElementById(`chat-file-${conversationId}`);
      if (fileInput instanceof HTMLInputElement) fileInput.value = "";
      await queryClient.invalidateQueries({ queryKey: ["conversation-messages", conversationId] });
      await queryClient.invalidateQueries({ queryKey: ["conversations", currentUserId] });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Message could not be sent.");
    } finally {
      setSending(false);
    }
  };

  const blockCounterpart = async () => {
    if (!counterpartId || blocked) return;
    const { error } = await supabase.rpc("set_chat_block", { _other_user_id: counterpartId, _blocked: true });
    if (error) return toast.error(error.message);
    setBlocked(true);
    toast.success("This account is blocked from messaging you.");
  };

  const submitReport = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!conversationId || reportDetails.trim().length < 3) return;
    const { error } = await supabase.rpc("submit_chat_report", {
      _conversation_id: conversationId,
      _category: reportCategory,
      _details: reportDetails.trim(),
    });
    if (error) return toast.error(error.message);
    setReporting(false);
    setReportDetails("");
    toast.success("Conversation reported to ProService.");
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex h-[85vh] max-h-[720px] flex-col overflow-hidden p-0 sm:max-w-lg">
        <DialogHeader className="flex-row items-center justify-between gap-3 border-b px-5 py-4 pr-12">
          <DialogTitle className="flex min-w-0 items-center gap-2 text-base">
            <MessageCircle className="h-4 w-4 shrink-0 text-primary" />
            <span className="truncate">{reporting ? "Report conversation" : title}</span>
          </DialogTitle>
          {!reporting && conversationId && (
            <div className="flex shrink-0 items-center gap-1">
              <Button variant="ghost" size="icon" title="Report conversation" aria-label="Report conversation" onClick={() => setReporting(true)}><AlertTriangle className="h-4 w-4" /></Button>
              {counterpartId && <Button variant="ghost" size="icon" title="Block this account" aria-label="Block this account" onClick={() => void blockCounterpart()} disabled={blocked}><ShieldBan className="h-4 w-4" /></Button>}
            </div>
          )}
        </DialogHeader>

        {reporting ? (
          <form onSubmit={(event) => { void submitReport(event); }} className="space-y-4 p-5">
            <label className="block text-xs font-semibold">Reason
              <select value={reportCategory} onChange={(event) => setReportCategory(event.target.value)} className="mt-1 h-10 w-full rounded-md border border-input bg-surface px-3 text-sm">
                <option value="spam">Spam</option><option value="abuse">Abusive behavior</option><option value="fraud">Fraud</option><option value="safety">Safety concern</option><option value="other">Other</option>
              </select>
            </label>
            <label className="block text-xs font-semibold">Details
              <Textarea value={reportDetails} onChange={(event) => setReportDetails(event.target.value)} maxLength={1000} rows={5} className="mt-1" placeholder="Describe what happened" />
            </label>
            <div className="flex flex-wrap justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setReporting(false)}>Back to chat</Button>
              <Button type="submit" disabled={reportDetails.trim().length < 3}>Send report</Button>
            </div>
          </form>
        ) : (
          <>
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4">
              <p className="border-b border-border pb-3 text-xs text-muted-foreground">Keep booking details here. Personal phone numbers aren’t shown in chat.</p>
              {messagesQuery.isLoading ? <p className="py-8 text-center text-sm text-muted-foreground">Loading messages…</p> : messagesQuery.isError ? (
                <div className="flex flex-wrap items-center justify-between gap-2 border-y border-border py-4 text-sm"><span>Messages couldn’t be loaded.</span><Button size="sm" variant="outline" onClick={() => { void messagesQuery.refetch(); }}>Try again</Button></div>
              ) : messagesQuery.data?.length ? messagesQuery.data.map((message) => {
                const mine = message.sender_id === currentUserId;
                return (
                  <div key={message.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                    <div className={`max-w-[84%] min-w-0 space-y-2 px-3 py-2 text-sm ${mine ? "bg-primary text-primary-foreground" : "border border-border bg-card"}`}>
                      {message.attachmentUrl && <a href={message.attachmentUrl} target="_blank" rel="noreferrer"><img src={message.attachmentUrl} alt="Private chat attachment" className="max-h-56 max-w-full object-contain" loading="lazy" /></a>}
                      {message.body && <p className="whitespace-pre-wrap break-words">{message.body}</p>}
                      {message.attachment_path && !message.attachmentUrl && <p className="text-xs">Photo unavailable</p>}
                      <time className={`block text-[10px] ${mine ? "text-primary-foreground/70" : "text-muted-foreground"}`}>{new Date(message.created_at).toLocaleString()}</time>
                    </div>
                  </div>
                );
              }) : <p className="py-8 text-center text-sm text-muted-foreground">No messages yet.</p>}
            </div>
            <form onSubmit={(event) => { void send(event); }} className="space-y-2 border-t bg-background p-3">
              {blocked && <p role="status" className="text-xs text-destructive">Messaging is blocked for this conversation.</p>}
              {attachment && <p className="text-xs text-muted-foreground">Photo attached: {attachment.name}</p>}
              <div className="flex items-end gap-2">
                <label className="grid h-10 w-10 shrink-0 cursor-pointer place-items-center" title="Attach a photo">
                  <ImagePlus className="h-5 w-5 text-primary" />
                  <Input id={`chat-file-${conversationId ?? "new"}`} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={sending || blocked} onChange={(event) => setAttachment(event.target.files?.[0] ?? null)} />
                </label>
                <Textarea value={body} onChange={(event) => setBody(event.target.value)} maxLength={2000} rows={1} placeholder="Write a message" className="min-h-10 max-h-28 resize-y" disabled={!conversationId || sending || blocked} />
                <Button type="submit" size="icon" aria-label="Send message" disabled={!conversationId || sending || blocked || (!body.trim() && !attachment)}>
                  {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                </Button>
              </div>
              {!conversationId && <p className="text-center text-xs text-muted-foreground">Opening secure conversation…</p>}
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}