import { useEffect, useRef, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Send, MessageCircle } from "lucide-react";
import type { Message } from "@/lib/types";

const QUICK_REPLIES = [
  "I'm outside",
  "Please wait 5 mins",
  "Share exact location",
  "I've arrived",
];

export function BookingChat({
  open,
  onOpenChange,
  bookingId,
  currentUserId,
  title = "Chat",
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  bookingId: string;
  currentUserId: string;
  title?: string;
}) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    let mounted = true;
    (async () => {
      const { data } = await supabase
        .from("messages")
        .select("*")
        .eq("booking_id", bookingId)
        .order("created_at", { ascending: true });
      if (mounted) setMessages((data ?? []) as Message[]);
    })();

    const ch = supabase
      .channel(`messages-${bookingId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages", filter: `booking_id=eq.${bookingId}` },
        (payload) => {
          setMessages((prev) => [...prev, payload.new as Message]);
        }
      )
      .subscribe();

    return () => {
      mounted = false;
      supabase.removeChannel(ch);
    };
  }, [open, bookingId]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages]);

  const send = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    setSending(true);
    const { error } = await supabase
      .from("messages")
      .insert({ booking_id: bookingId, sender_id: currentUserId, body: trimmed });
    setSending(false);
    if (error) return toast.error(error.message);
    setBody("");
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md rounded-3xl p-0 overflow-hidden flex flex-col h-[85vh] sm:h-[600px]">
        <DialogHeader className="px-5 py-4 border-b">
          <DialogTitle className="flex items-center gap-2 text-base">
            <MessageCircle className="w-4 h-4 text-primary" /> {title}
          </DialogTitle>
        </DialogHeader>

        <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-3 space-y-2 bg-muted/20">
          {messages.length === 0 && (
            <p className="text-center text-xs text-muted-foreground py-8">
              No messages yet. Say hi 👋
            </p>
          )}
          {messages.map((m) => {
            const mine = m.sender_id === currentUserId;
            return (
              <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[78%] rounded-2xl px-3.5 py-2 text-sm shadow-soft ${
                    mine
                      ? "bg-gradient-primary text-primary-foreground rounded-br-md"
                      : "bg-card border border-border rounded-bl-md"
                  }`}
                >
                  <p className="whitespace-pre-wrap break-words">{m.body}</p>
                  <p className={`text-[9px] mt-1 ${mine ? "text-primary-foreground/70" : "text-muted-foreground"}`}>
                    {new Date(m.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        <div className="border-t bg-background">
          <div className="flex gap-1.5 overflow-x-auto px-3 py-2">
            {QUICK_REPLIES.map((q) => (
              <button
                key={q}
                onClick={() => send(q)}
                disabled={sending}
                className="text-xs whitespace-nowrap px-3 py-1.5 rounded-full bg-secondary hover:bg-secondary/70 transition"
              >
                {q}
              </button>
            ))}
          </div>
          <form
            onSubmit={(e) => { e.preventDefault(); send(body); }}
            className="flex gap-2 p-3 pt-0"
          >
            <Input
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Type a message…"
              maxLength={500}
              className="rounded-xl"
            />
            <Button type="submit" disabled={sending || !body.trim()} className="rounded-xl bg-gradient-primary">
              <Send className="w-4 h-4" />
            </Button>
          </form>
        </div>
      </DialogContent>
    </Dialog>
  );
}
