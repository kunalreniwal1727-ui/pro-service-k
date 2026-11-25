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

const demoAccountSchema = z.object({
  userId: z.string().uuid(),
  isDemo: z.boolean(),
});

const deleteDemoAccountSchema = z.object({
  userId: z.string().uuid(),
});

export const adminCleanPlatformData = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => flagsSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { runAuditedAdminAction } = await import("./admin-audit.server");
    return runAuditedAdminAction(context.userId, "platform_cleanup", null, async () => {
    const { data: isSuperAdmin, error: roleError } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "super_admin",
    });
    if (roleError || !isSuperAdmin) {
      throw new Error("Forbidden: only the platform owner can clean data");
    }

    const { data: result, error } = await context.supabase.rpc("admin_clean_platform_data", {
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
  });

export const adminSetDemoAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => demoAccountSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { runAuditedAdminAction } = await import("./admin-audit.server");
    return runAuditedAdminAction(context.userId, "demo_mark", data.userId, async () => {
    const [adminRole, ownerRole] = await Promise.all([
      context.supabase.rpc("has_role", {
        _user_id: context.userId,
        _role: "admin",
      }),
      context.supabase.rpc("has_role", {
        _user_id: context.userId,
        _role: "super_admin",
      }),
    ]);

    if (adminRole.error || ownerRole.error || (!adminRole.data && !ownerRole.data)) {
      throw new Error("Only Admins can manage demo accounts.");
    }

    const { error } = await context.supabase.rpc("admin_set_demo_account", {
      _user_id: data.userId,
      _is_demo: data.isDemo,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
    });
  });

export const adminDeleteDemoAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => deleteDemoAccountSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { runAuditedAdminAction } = await import("./admin-audit.server");
    return runAuditedAdminAction(context.userId, "demo_remove", data.userId, async () => {
    const [adminRole, ownerRole] = await Promise.all([
      context.supabase.rpc("has_role", {
        _user_id: context.userId,
        _role: "admin",
      }),
      context.supabase.rpc("has_role", {
        _user_id: context.userId,
        _role: "super_admin",
      }),
    ]);

    if (adminRole.error || ownerRole.error || (!adminRole.data && !ownerRole.data)) {
      throw new Error("Only Admins can remove demo accounts.");
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await context.supabase.rpc("admin_delete_demo_account", {
      _user_id: data.userId,
    });
    if (error) throw new Error(error.message);

    const cleanupResults = await Promise.all(
      ["avatars", "pros", "documents"].map(async (bucket) => {
        try {
          const { data: files, error: listError } = await supabaseAdmin.storage
            .from(bucket)
            .list(data.userId, { limit: 1000 });
          if (listError) return false;

          const paths = (files ?? [])
            .filter((file) => file.id !== null)
            .map((file) => `${data.userId}/${file.name}`);
          if (paths.length === 0) return true;

          const { error: removeError } = await supabaseAdmin.storage.from(bucket).remove(paths);
          return !removeError;
        } catch {
          return false;
        }
      }),
    );

    return { ok: true, uploadedFilesRemoved: cleanupResults.every(Boolean) };
    });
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
