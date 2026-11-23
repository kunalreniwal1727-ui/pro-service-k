import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Database, Json } from "@/integrations/supabase/types";
import type { DisputeCategory } from "@/lib/types";

export type SupportCase = Omit<
  Database["public"]["Tables"]["disputes"]["Row"],
  "admin_notes" | "submission_key"
>;
export type SupportTimelineEvent = Database["public"]["Tables"]["dispute_timeline"]["Row"];
export type BookingEvent = Database["public"]["Tables"]["booking_events"]["Row"];
export type ProtectionStatus = Database["public"]["Functions"]["get_my_booking_protection"]["Returns"][number];
export type SupportStatus = Database["public"]["Enums"]["dispute_status"];
export type SupportPriority = Database["public"]["Enums"]["dispute_priority"];

export type BookingProtectionSettings = {
  enabled: boolean;
  eligible_categories: string[];
  support_window_days: number;
  issue_categories: DisputeCategory[];
  resolution_options: string[];
  updated_at: string | null;
};

type SelectedSupportCase = Pick<
  SupportCase,
  | "id"
  | "booking_id"
  | "reporter_id"
  | "reported_user_id"
  | "category"
  | "description"
  | "evidence_urls"
  | "status"
  | "priority"
  | "resolution"
  | "resolved_at"
  | "created_at"
  | "updated_at"
>;

function parseSubmissionResult(value: Json): { id: string; reference: string; created: boolean } {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Support case could not be confirmed. Please check your cases before retrying.");
  }
  const id = value["id"];
  const reference = value["reference"];
  const created = value["created"];
  if (typeof id !== "string" || typeof reference !== "string" || typeof created !== "boolean") {
    throw new Error("Support case could not be confirmed. Please check your cases before retrying.");
  }
  return { id, reference, created };
}

export function useMySupportCases(userId: string | undefined) {
  return useQuery({
    queryKey: ["disputes", "mine", userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      if (!userId) return [];
      const { data, error } = await supabase
        .from("disputes")
        .select("id, booking_id, reporter_id, reported_user_id, category, description, evidence_urls, status, priority, resolution, resolved_at, created_at, updated_at")
        .or(`reporter_id.eq.${userId},reported_user_id.eq.${userId}`)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as SelectedSupportCase[];
    },
  });
}

export function useAdminSupportCases(enabled: boolean) {
  return useQuery({
    queryKey: ["disputes", "admin"],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("disputes")
        .select("id, booking_id, reporter_id, reported_user_id, category, description, evidence_urls, status, priority, resolution, resolved_at, created_at, updated_at")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as SelectedSupportCase[];
    },
  });
}

export function useSupportTimeline(caseId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: ["disputes", "timeline", caseId],
    enabled: Boolean(caseId) && enabled,
    queryFn: async () => {
      if (!caseId) return [];
      const { data, error } = await supabase
        .from("dispute_timeline")
        .select("id, dispute_id, actor_id, action, note, customer_visible, created_at")
        .eq("dispute_id", caseId)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return (data ?? []) as SupportTimelineEvent[];
    },
  });
}

export function useBookingEvents(bookingIds: string[], enabled = true) {
  const stableIds = [...bookingIds].sort();
  return useQuery({
    queryKey: ["booking-events", stableIds],
    enabled: enabled && stableIds.length > 0,
    queryFn: async () => {
      if (stableIds.length === 0) return [];
      const { data, error } = await supabase
        .from("booking_events")
        .select("id, booking_id, actor_id, event_type, previous_status, new_status, details, created_at")
        .in("booking_id", stableIds)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return (data ?? []) as BookingEvent[];
    },
  });
}

export function useBookingProtection(bookingIds: string[], enabled = true) {
  const stableIds = [...bookingIds].sort();
  return useQuery({
    queryKey: ["booking-protection", stableIds],
    enabled: enabled && stableIds.length > 0,
    queryFn: async () => {
      if (stableIds.length === 0) return [];
      const { data, error } = await supabase.rpc("get_my_booking_protection", { _booking_ids: stableIds });
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useBookingProtectionSettings(enabled: boolean) {
  return useQuery({
    queryKey: ["booking-protection-settings"],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_booking_protection_settings");
      if (error) throw error;
      return data as unknown as BookingProtectionSettings;
    },
  });
}

export async function submitBookingSupportCase(input: {
  requestId: string;
  bookingId: string;
  category: DisputeCategory;
  description: string;
  evidencePaths: string[];
}) {
  const { data, error } = await supabase.rpc("submit_booking_support_case", {
    _request_id: input.requestId,
    _booking_id: input.bookingId,
    _category: input.category,
    _description: input.description,
    _evidence_paths: input.evidencePaths,
  });
  if (error) throw error;
  return parseSubmissionResult(data);
}

export async function replyToBookingSupportCase(caseId: string, message: string) {
  const { error } = await supabase.rpc("reply_booking_support_case", { _case_id: caseId, _message: message });
  if (error) throw error;
}

export async function manageBookingSupportCase(input: {
  caseId: string;
  status: SupportStatus;
  priority: SupportPriority;
  customerUpdate: string | null;
  internalNote: string | null;
  resolution: string | null;
}) {
  const { error } = await supabase.rpc("admin_manage_support_case", {
    _case_id: input.caseId,
    _status: input.status,
    _priority: input.priority,
    _customer_update: input.customerUpdate ?? "",
    _internal_note: input.internalNote ?? "",
    _resolution: input.resolution ?? "",
  });
  if (error) throw error;
}

export async function saveBookingProtectionSettings(input: Omit<BookingProtectionSettings, "updated_at">) {
  const { data, error } = await supabase.rpc("save_booking_protection_settings", { _input: input });
  if (error) throw error;
  return data as unknown as BookingProtectionSettings;
}

export async function createSupportEvidenceLinks(paths: string[]) {
  return Promise.all(paths.map(async (path) => {
    const { data, error } = await supabase.storage.from("dispute-evidence").createSignedUrl(path, 300);
    if (error) throw error;
    return { path, url: data.signedUrl };
  }));
}

export function supportCaseReference(id: string) {
  return `PSC-${id.replaceAll("-", "").toUpperCase()}`;
}