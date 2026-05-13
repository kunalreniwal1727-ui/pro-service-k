import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

const flagsSchema = z.object({
  delete_users: z.boolean().default(false),
  delete_professionals: z.boolean().default(false),
  delete_bookings: z.boolean().default(false),
  delete_reviews: z.boolean().default(false),
  delete_disputes: z.boolean().default(false),
  delete_messages: z.boolean().default(false),
});

const OWNER_EMAIL = "kunal17@gmail.com";

export const adminCleanPlatformData = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => flagsSchema.parse(input))
  .handler(async ({ data, context }) => {
    const claims = context.claims as { email?: string } | undefined;
    const email = claims?.email?.toLowerCase();
    if (email !== OWNER_EMAIL) {
      throw new Error("Forbidden: only the platform owner can clean data");
    }
    const { data: result, error } = await supabaseAdmin.rpc("admin_clean_platform_data", {
      _delete_users: data.delete_users,
      _delete_professionals: data.delete_professionals,
      _delete_bookings: data.delete_bookings,
      _delete_reviews: data.delete_reviews,
      _delete_disputes: data.delete_disputes,
      _delete_messages: data.delete_messages,
    });
    if (error) throw new Error(error.message);
    return { ok: true, summary: JSON.stringify(result ?? {}) };
  });
