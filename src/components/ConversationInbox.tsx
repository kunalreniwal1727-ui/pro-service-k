import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { MessageCircle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BookingChat } from "@/components/BookingChat";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import type { ConversationPreview } from "@/lib/types";

export function ConversationInbox() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<ConversationPreview | null>(null);
  const conversations = useQuery({
    queryKey: ["conversations", user?.id],
    enabled: Boolean(user?.id),
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_my_conversations");
      if (error) throw error;
      return (data ?? []) as ConversationPreview[];
    },
  });

  useEffect(() => {
    if (!user?.id) return;
    const channel = supabase
      .channel(`conversation-inbox-${user.id}-${crypto.randomUUID()}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${user.id}` }, (payload) => {
        const notification = payload.new as { title?: string };
        if (notification.title === "New ProService message") {
          void queryClient.invalidateQueries({ queryKey: ["conversations", user.id] });
        }
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "bookings" }, () => {
        void queryClient.invalidateQueries({ queryKey: ["conversations", user.id] });
      })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [user?.id, queryClient]);

  return (
    <section className="min-w-0 space-y-4">
      <header className="border-b border-border pb-4">
        <h1 className="text-2xl font-extrabold">Messages</h1>
        <p className="mt-1 text-sm text-muted-foreground">Private chats tied to your bookings.</p>
      </header>
      {conversations.isLoading ? <div className="h-40 animate-pulse bg-muted" /> : conversations.isError ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-y border-border py-5"><p className="text-sm text-muted-foreground">Messages couldn’t be loaded.</p><Button variant="outline" onClick={() => { void conversations.refetch(); }}><RefreshCw className="h-4 w-4" /> Try again</Button></div>
      ) : conversations.data?.length ? (
        <div className="divide-y divide-border">
          {conversations.data.map((conversation) => (
            <Button key={conversation.conversation_id} variant="ghost" onClick={() => setSelected(conversation)} className="h-auto w-full justify-start gap-3 rounded-none px-2 py-4 text-left">
              <span className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-full bg-sage text-primary">
                {conversation.counterpart_avatar_url ? <img src={conversation.counterpart_avatar_url} alt="" className="h-full w-full object-cover" /> : <MessageCircle className="h-5 w-5" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center justify-between gap-2"><span className="truncate text-sm font-semibold">{conversation.counterpart_name}</span><time className="shrink-0 text-[10px] text-muted-foreground">{new Date(conversation.last_message_at).toLocaleDateString()}</time></span>
                <span className="mt-0.5 block truncate text-xs text-muted-foreground">{conversation.last_message ?? conversation.category ?? "Conversation started"}</span>
                <span className="mt-1 block truncate text-[10px] capitalize text-muted-foreground">{conversation.category ?? "Service"} · {conversation.booking_status ?? "Booking"}</span>
              </span>
              {conversation.unread_count > 0 && <span className="grid h-6 min-w-6 shrink-0 place-items-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">{conversation.unread_count}</span>}
            </Button>
          ))}
        </div>
      ) : (
        <div className="border-y border-border py-10 text-center">
          <MessageCircle className="mx-auto h-7 w-7 text-muted-foreground" />
          <p className="mt-3 font-semibold">No eligible booking chats yet</p>
          <p className="mt-1 text-sm text-muted-foreground">Chats appear here after a professional accepts your booking.</p>
        </div>
      )}
      {selected?.booking_id && user?.id && <BookingChat open onOpenChange={(open) => { if (!open) setSelected(null); }} currentUserId={user.id} bookingId={selected.booking_id} conversationId={selected.conversation_id} counterpartId={selected.counterpart_id} title={selected.counterpart_name} />}
    </section>
  );
}