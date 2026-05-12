// Shared domain types backed by Supabase tables.

export interface Profile {
  id: string;
  name: string;
  email: string | null;
  avatar_url: string | null;
  phone: string | null;
  city: string | null;
}

export interface Professional {
  id: string;
  user_id: string;
  name: string;
  category: string;
  city: string;
  phone: string | null;
  experience: number;
  rate: number;
  bio: string;
  skills: string[];
  rating: number;
  reviews_count: number;
  available: boolean;
  photo_url: string | null;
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
export type PaymentStatus = "unpaid" | "paid" | "refunded";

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
  rejection_reason: string | null;
  created_at: string;
  professional?: Professional;
  customer?: Profile;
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
  booking_id: string;
  sender_id: string;
  body: string;
  created_at: string;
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
