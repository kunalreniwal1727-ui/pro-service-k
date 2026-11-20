import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const flagsSchema = z.object({
  delete_users: z.boolean().default(false),
  delete_professionals: z.boolean().default(false),
  delete_bookings: z.boolean().default(false),
  delete_reviews: z.boolean().default(false),
  delete_disputes: z.boolean().default(false),
  delete_messages: z.boolean().default(false),
});

export const adminCleanPlatformData = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => flagsSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { data: isSuperAdmin, error: roleError } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "super_admin",
    });
    if (roleError || !isSuperAdmin) {
      throw new Error("Forbidden: only the platform owner can clean data");
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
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

export const getOwnerSetupStatus = createServerFn({ method: "GET" }).handler(async () => {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin
    .from("owner_setup_state")
    .select("id")
    .eq("id", true)
    .maybeSingle();

  if (error) {
    console.error("Could not read Admin owner setup state", error.message);
    throw new Error("Could not check owner setup status");
  }

  return {
    configured: Boolean(process.env["ADMIN_OWNER_EMAIL"]?.trim()),
    complete: Boolean(data),
  };
});

export const completeOwnerSetup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const configuredEmail = process.env["ADMIN_OWNER_EMAIL"]?.trim().toLowerCase();
    if (!configuredEmail) {
      throw new Error("Owner setup is not configured yet.");
    }

    const authorization = getRequest()?.headers.get("authorization");
    const accessToken = authorization?.startsWith("Bearer ")
      ? authorization.slice("Bearer ".length)
      : null;
    if (!accessToken) {
      throw new Error("A verified owner session is required.");
    }

    const { data: { user }, error: userError } = await context.supabase.auth.getUser(accessToken);
    if (
      userError ||
      !user?.email ||
      !user.email_confirmed_at ||
      user.email.toLowerCase() !== configuredEmail
    ) {
      throw new Error("This verified account cannot complete Admin owner setup.");
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.rpc("complete_admin_owner_setup", {
      _user_id: user.id,
    });
    if (error) {
      console.error("Admin owner setup failed", error.message);
      throw new Error("Owner setup could not be completed. Please review the Admin setup status.");
    }

    return { ok: true };
  });
