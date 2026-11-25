import { supabaseAdmin } from "@/integrations/supabase/client.server";

export async function runAuditedAdminAction<T>(
  actorId: string,
  action: string,
  targetId: string | null,
  operation: () => Promise<T>,
): Promise<T> {
  try {
    const result = await operation();
    const { error } = await supabaseAdmin.from("admin_security_audit").insert({
      actor_id: actorId, action, target_table: "admin_actions", target_id: targetId, outcome: "success",
    });
    if (error) console.error("Admin security audit could not be saved");
    return result;
  } catch (error) {
    const denied = error instanceof Error && /forbidden|only admins|only the platform owner/i.test(error.message);
    const { error: auditError } = await supabaseAdmin.from("admin_security_audit").insert({
      actor_id: actorId, action, target_table: "admin_actions", target_id: targetId,
      outcome: denied ? "denied" : "failure",
    });
    if (auditError) console.error("Admin security audit could not be saved");
    throw error;
  }
}