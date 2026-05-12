// LocalStorage-backed state for ProService demo.
import { useEffect, useState } from "react";

export type Role = "customer" | "professional";
export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
}

export interface Professional {
  id: string;
  name: string;
  category: string;
  city: string;
  phone?: string;
  experience: number;
  rate: number;
  bio: string;
  skills: string[];
  rating: number;
  reviews: number;
  available: boolean;
  photo: string;
}

export interface Booking {
  id: string;
  proId: string;
  proName: string;
  category: string;
  customerName: string;
  date: string;
  time: string;
  address: string;
  notes?: string;
  price: number;
  status: "pending" | "confirmed" | "completed" | "cancelled";
  createdAt: number;
}

const KEYS = {
  user: "ps_user",
  pros: "ps_pros",
  bookings: "ps_bookings",
  favs: "ps_favs",
};

function read<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write<T>(key: string, val: T) {
  if (typeof window === "undefined") return;
  localStorage.setItem(key, JSON.stringify(val));
  window.dispatchEvent(new CustomEvent("ps:store", { detail: key }));
}

export function useStore<T>(key: string, fallback: T) {
  const [value, setValue] = useState<T>(fallback);
  useEffect(() => {
    setValue(read<T>(key, fallback));
    const onChange = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (detail === key) setValue(read<T>(key, fallback));
    };
    window.addEventListener("ps:store", onChange);
    return () => window.removeEventListener("ps:store", onChange);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const update = (v: T | ((prev: T) => T)) => {
    const next = typeof v === "function" ? (v as (p: T) => T)(read<T>(key, fallback)) : v;
    write(key, next);
    setValue(next);
  };
  return [value, update] as const;
}

export const useUser = () => useStore<User | null>(KEYS.user, null);
export const useFavorites = () => useStore<string[]>(KEYS.favs, []);

export function useProfessionals() {
  return useStore<Professional[]>(KEYS.pros, SEED_PROS);
}
export function useBookings() {
  return useStore<Booking[]>(KEYS.bookings, []);
}

export const CATEGORIES = [
  { id: "cleaning", name: "Cleaning", icon: "✨", color: "oklch(0.85 0.12 200)" },
  { id: "plumbing", name: "Plumbing", icon: "🔧", color: "oklch(0.85 0.12 240)" },
  { id: "electrical", name: "Electrical", icon: "⚡", color: "oklch(0.88 0.14 90)" },
  { id: "painting", name: "Painting", icon: "🎨", color: "oklch(0.85 0.14 30)" },
  { id: "ac-repair", name: "AC Repair", icon: "❄️", color: "oklch(0.88 0.10 220)" },
  { id: "carpentry", name: "Carpentry", icon: "🪚", color: "oklch(0.84 0.11 50)" },
  { id: "salon", name: "Salon at Home", icon: "💇", color: "oklch(0.86 0.13 340)" },
  { id: "pest", name: "Pest Control", icon: "🐜", color: "oklch(0.84 0.11 130)" },
];

export const SEED_PROS: Professional[] = [
  {
    id: "p1",
    name: "Aarav Mehta",
    category: "cleaning",
    city: "Mumbai",
    experience: 6,
    rate: 499,
    bio: "Deep-cleaning expert. Eco-friendly products. Punctual & friendly.",
    skills: ["Deep cleaning", "Sofa", "Kitchen"],
    rating: 4.9,
    reviews: 312,
    available: true,
    photo: "https://i.pravatar.cc/300?img=12",
  },
  {
    id: "p2",
    name: "Sara Khan",
    category: "salon",
    city: "Bengaluru",
    experience: 8,
    rate: 899,
    bio: "Certified stylist. Bridal makeup, hair & spa at your doorstep.",
    skills: ["Makeup", "Hair", "Spa"],
    rating: 5.0,
    reviews: 540,
    available: true,
    photo: "https://i.pravatar.cc/300?img=47",
  },
  {
    id: "p3",
    name: "Ravi Sharma",
    category: "plumbing",
    city: "Delhi",
    experience: 12,
    rate: 399,
    bio: "Licensed plumber. Leak fixes, fittings, and installations.",
    skills: ["Leak repair", "Fittings", "Installation"],
    rating: 4.8,
    reviews: 220,
    available: true,
    photo: "https://i.pravatar.cc/300?img=33",
  },
  {
    id: "p4",
    name: "Neha Patel",
    category: "painting",
    city: "Pune",
    experience: 5,
    rate: 1299,
    bio: "Premium interior painting & textures. Transforming homes daily.",
    skills: ["Interior", "Texture", "Waterproofing"],
    rating: 4.7,
    reviews: 178,
    available: false,
    photo: "https://i.pravatar.cc/300?img=45",
  },
  {
    id: "p5",
    name: "Vikram Singh",
    category: "electrical",
    city: "Mumbai",
    experience: 9,
    rate: 449,
    bio: "Electrician. Wiring, switches, fans, light installations.",
    skills: ["Wiring", "Switches", "Lighting"],
    rating: 4.9,
    reviews: 410,
    available: true,
    photo: "https://i.pravatar.cc/300?img=15",
  },
  {
    id: "p6",
    name: "Priya Iyer",
    category: "ac-repair",
    city: "Chennai",
    experience: 7,
    rate: 599,
    bio: "AC service & gas refill. Same-day diagnosis guarantee.",
    skills: ["AC service", "Gas refill", "Install"],
    rating: 4.8,
    reviews: 256,
    available: true,
    photo: "https://i.pravatar.cc/300?img=49",
  },
  {
    id: "p7",
    name: "Imran Sheikh",
    category: "carpentry",
    city: "Hyderabad",
    experience: 10,
    rate: 549,
    bio: "Custom furniture & repairs. Precision woodwork.",
    skills: ["Furniture", "Repair", "Polishing"],
    rating: 4.7,
    reviews: 132,
    available: true,
    photo: "https://i.pravatar.cc/300?img=8",
  },
  {
    id: "p8",
    name: "Anjali Rao",
    category: "pest",
    city: "Bengaluru",
    experience: 4,
    rate: 799,
    bio: "Eco-safe pest control for homes. 30-day warranty.",
    skills: ["General", "Termite", "Cockroach"],
    rating: 4.6,
    reviews: 96,
    available: true,
    photo: "https://i.pravatar.cc/300?img=44",
  },
];

export function uid() {
  return Math.random().toString(36).slice(2, 10);
}
