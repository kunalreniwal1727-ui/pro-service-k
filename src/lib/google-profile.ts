import type { User } from "@supabase/supabase-js";
import type { Profile } from "./types";

/** Fill only missing account details; never import Google claims as privileges. */
export function googleProfileDefaults(user: Pick<User, "identities" | "app_metadata" | "user_metadata" | "email">, profile: Pick<Profile, "name" | "avatar_url">): { name?: string; avatar_url?: string } {
  const identity = user.identities?.find((item) => item.provider === "google");
  const metadata = identity?.identity_data ?? (user.app_metadata["provider"] === "google" ? user.user_metadata : null);
  if (!metadata) return {};
  const updates: { name?: string; avatar_url?: string } = {};
  const name = metadata["full_name"] ?? metadata["name"];
  if ((!profile.name.trim() || profile.name === user.email?.split("@")[0]) && typeof name === "string" && name.trim()) {
    updates.name = name.trim().slice(0, 80);
  }
  const photo = metadata["avatar_url"] ?? metadata["picture"];
  if (!profile.avatar_url && typeof photo === "string") {
    try {
      const url = new URL(photo);
      if (url.protocol === "https:") updates.avatar_url = url.href;
    } catch { /* Invalid provider image URLs are not used. */ }
  }
  return updates;
}