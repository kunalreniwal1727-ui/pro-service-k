// Shared domain types backed by Supabase tables.

export interface Profile {
  id: string;
  name: string;
  email: string | null;
  avatar_url: string | null;
  phone: string | null;
  city: string | null;
  address: string | null;
  bio: string | null;
}

export interface ProfessionalSummary {
  id: string;
  name: string;
  category: string;
  city: string;
  experience: number;
  rate: number;
  bio: string;
  skills: string[];
  rating: number;
  reviews_count: number;
  available: boolean;
  photo_url: string | null;
  is_online?: boolean;
  quick_service_enabled?: boolean;
  approximate_distance_km?: number;
  location_age_seconds?: number;
  verification_status?: string;
  account_suspended?: boolean;
}

export interface Professional extends ProfessionalSummary {
  user_id: string;
}


export interface RebookingDefaults {
  bookingId: string;
  date: string;
  time: string;
  address: string;
  notes: string | null;
  packageId: string | null;
  durationMinutes: number | null;
}

export type BookingStatus =
  | "pending"
  | "accepted"
  | "rejected"
  | "confirmed"
  | "on_the_way"
  | "arriving"
  | "reached"
  | "started"
  | "in_progress"
  | "completed"
  | "cancelled";
export type PaymentStatus =
  | "pending"
  | "unpaid"
  | "token_paid"
  | "remaining_due"
  | "paid"
  | "fully_paid"
  | "failed"
  | "refunded";

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  pending: "Unpaid",
  unpaid: "Unpaid",
  token_paid: "Partially paid",
  remaining_due: "Remaining due",
  paid: "Paid",
  fully_paid: "Fully paid",
  failed: "Payment failed",
  refunded: "Refunded",
};

export interface Booking {
  id: string;
  customer_id: string;
  professional_id: string;
  category: string;
  date: string;
  time: string;
  address: string;
  notes: string | null;
  price: number;
  status: BookingStatus;
  payment_status: PaymentStatus;
  token_amount: number;
  remaining_amount: number;
  platform_fee: number;
  commission_rate: number | null;
  token_paid_at: string | null;
  remaining_paid_at: string | null;
  remaining_method: string | null;
  pro_confirmed_payment: boolean;
  stripe_session_id: string | null;
  rejection_reason: string | null;
  completed_at: string | null;
  service_value: number;
  package_id?: string | null;
  duration_minutes?: number | null;
  reward_discount?: number;
  request_type?: "standard" | "quick";
  created_at: string;
  professional?: Professional;
  customer?: Pick<Profile, "id" | "name" | "avatar_url">;
  protection_eligible?: boolean;
  protection_window_ends_at?: string | null;
  is_repeat_booking?: boolean;
}

export const ACTIVE_BOOKING_STATUSES: BookingStatus[] = [
  "accepted",
  "confirmed",
  "on_the_way",
  "arriving",
  "reached",
  "started",
  "in_progress",
];

export const BOOKING_CHAT_STATUSES = new Set<string>([
  ...ACTIVE_BOOKING_STATUSES,
  "completed",
]);

export function canAccessBookingChat(status: unknown): boolean {
  return typeof status === "string" && BOOKING_CHAT_STATUSES.has(status);
}

export const BOOKING_STATUS_LABELS: Record<BookingStatus, string> = {
  pending: "Pending",
  accepted: "Accepted",
  rejected: "Rejected",
  confirmed: "Confirmed",
  on_the_way: "On the way",
  arriving: "Arriving soon",
  reached: "Reached location",
  started: "Service started",
  in_progress: "In progress",
  completed: "Completed",
  cancelled: "Cancelled",
};

export type NotificationType =
  | "booking_created"
  | "booking_confirmed"
  | "booking_cancelled"
  | "booking_completed"
  | "system";

export interface Notification {
  id: string;
  user_id: string;
  type: NotificationType;
  title: string;
  body: string | null;
  link: string | null;
  read: boolean;
  created_at: string;
}

export interface Message {
  id: string;
  booking_id: string | null;
  conversation_id: string;
  sender_id: string;
  body: string;
  attachment_path: string | null;
  created_at: string;
}

export interface SavedLocation {
  id: string;
  label: string;
  address: string;
  city: string;
  latitude: number | null;
  longitude: number | null;
  accuracy_m: number | null;
  is_default: boolean;
  created_at: string;
}

export interface ProfessionalPresence {
  id: string;
  verification_status: string;
  name: string;
  available: boolean;
  is_online: boolean;
  online_until: string | null;
  quick_service_enabled: boolean;
  location_sharing_enabled: boolean;
}

export interface ConversationPreview {
  conversation_id: string;
  booking_id: string | null;
  professional_id: string;
  customer_id: string;
  counterpart_id: string;
  counterpart_name: string;
  counterpart_avatar_url: string | null;
  category: string | null;
  booking_status: string | null;
  booking_date: string | null;
  booking_time: string | null;
  last_message: string | null;
  last_message_at: string;
  unread_count: number;
}

export interface BookingOtp {
  booking_id: string;
  code: string;
  attempts: number;
  verified_at: string | null;
  expires_at: string;
}

export interface Wallet {
  id: string;
  user_id: string;
  balance: number;
  currency: string;
}

export interface Review {
  id: string;
  booking_id: string;
  customer_id: string;
  professional_id: string;
  rating: number;
  comment: string | null;
  photos: string[];
  tags: string[];
  created_at: string;
  customer?: Pick<Profile, "id" | "name" | "avatar_url">;
}

export const REVIEW_TAGS = [
  "On Time",
  "Professional",
  "Clean Work",
  "Good Behavior",
  "Fast Service",
] as const;

export type PackageTier = "basic" | "standard" | "premium";

export interface ServicePackage {
  id: string;
  professional_id: string;
  tier: PackageTier;
  name: string;
  price: number;
  duration_minutes: number;
  description: string;
  includes: string[];
  addons: string[];
  is_active: boolean;
}

export type DisputeStatus = "open" | "under_review" | "awaiting_customer_response" | "resolved" | "closed" | "rejected";
export type DisputePriority = "low" | "medium" | "high" | "urgent";
export type DisputeCategory =
  | "no_show"
  | "poor_quality"
  | "fake_behavior"
  | "wrong_pricing"
  | "abuse"
  | "payment_issue"
  | "spam_fraud"
  | "incorrect_service"
  | "booking_problem"
  | "other";

export const DISPUTE_CATEGORIES: { id: DisputeCategory; label: string }[] = [
  { id: "no_show", label: "Professional did not arrive" },
  { id: "poor_quality", label: "Service quality issue" },
  { id: "incorrect_service", label: "Incorrect service delivered" },
  { id: "fake_behavior", label: "Professional behavior concern" },
  { id: "wrong_pricing", label: "Pricing dispute" },
  { id: "abuse", label: "Safety or conduct concern" },
  { id: "booking_problem", label: "Booking-related problem" },
  { id: "payment_issue", label: "Payment issue" },
  { id: "spam_fraud", label: "Spam / fraud" },
  { id: "other", label: "Other" },
];

export const DISPUTE_STATUS_LABELS: Record<DisputeStatus, string> = {
  open: "Submitted",
  under_review: "Under Review",
  awaiting_customer_response: "Awaiting Customer Response",
  resolved: "Resolved",
  closed: "Closed",
  rejected: "Closed",
};

export interface Dispute {
  id: string;
  booking_id: string | null;
  reporter_id: string;
  reported_user_id: string | null;
  category: DisputeCategory;
  description: string;
  evidence_urls: string[];
  status: DisputeStatus;
  priority: DisputePriority;
  admin_notes: string | null;
  resolution: string | null;
  resolved_at: string | null;
  created_at: string;
  updated_at: string;
}

export const CATEGORIES = [
  { id: "cleaning", name: "Cleaning", icon: "✨", color: "oklch(0.92 0.06 200)" },
  { id: "plumbing", name: "Plumbing", icon: "🔧", color: "oklch(0.92 0.06 240)" },
  { id: "electrical", name: "Electrical", icon: "⚡", color: "oklch(0.94 0.08 90)" },
  { id: "painting", name: "Painting", icon: "🎨", color: "oklch(0.92 0.08 30)" },
  { id: "ac-repair", name: "AC Repair", icon: "❄️", color: "oklch(0.94 0.06 220)" },
  { id: "carpentry", name: "Carpentry", icon: "🪚", color: "oklch(0.92 0.07 50)" },
  { id: "salon", name: "Salon at Home", icon: "💇", color: "oklch(0.93 0.08 340)" },
  { id: "pest", name: "Pest Control", icon: "🐜", color: "oklch(0.92 0.06 130)" },
] as const;
