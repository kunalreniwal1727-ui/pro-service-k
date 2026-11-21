import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";

export const rewardOptionSchema = z.object({ id: z.string(), points: z.number(), discount: z.coerce.number() });
export const rewardConfigSchema = z.object({
  enabled: z.boolean(), points_per_unit: z.number(), unit_value: z.coerce.number(),
  restore_on_cancel: z.boolean(), expiry_days: z.number(), options: z.array(rewardOptionSchema),
});
const accountSchema = z.object({
  user_id: z.string(), balance: z.number(), lifetime_earned: z.number(), redeemed: z.number(),
  debt_points: z.number(), suspended: z.boolean(), name: z.string().nullable().optional(),
});
const transactionSchema = z.object({
  id: z.string(), user_id: z.string(), kind: z.string(), points: z.number(), reason: z.string(),
  booking_id: z.string().nullable(), created_at: z.string(), expires_at: z.string().nullable(),
});
export const campaignSchema = z.object({
  id: z.string(), name: z.string(), kind: z.enum(["first", "repeat", "milestone", "bonus"]),
  points: z.number(), every_n: z.number(), max_per_customer: z.number(),
  starts_at: z.string(), ends_at: z.string(), active: z.boolean(),
});
const rewardsSchema = z.object({
  account: accountSchema, config: rewardConfigSchema, pending_points: z.number(),
  transactions: z.array(transactionSchema), campaigns: z.array(campaignSchema), next_expiry: z.string().nullable(),
});
const adminSchema = z.object({
  config: rewardConfigSchema, accounts: z.array(accountSchema), transactions: z.array(transactionSchema),
  campaigns: z.array(campaignSchema), total_issued: z.coerce.number(), total_redeemed: z.coerce.number(),
  audit: z.array(z.object({ id: z.string(), action: z.string(), reason: z.string(), created_at: z.string(), actor_id: z.string() })),
});
export type RewardOption = z.infer<typeof rewardOptionSchema>;
export type RewardConfig = z.infer<typeof rewardConfigSchema>;
export type RewardCampaign = z.infer<typeof campaignSchema>;
export type RewardTransaction = z.infer<typeof transactionSchema>;
export type RewardsData = z.infer<typeof rewardsSchema>;
export type AdminRewardsData = z.infer<typeof adminSchema>;

export function useRewards(userId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: ["rewards", userId], enabled: Boolean(userId) && enabled,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_my_rewards");
      if (error) throw new Error(error.message);
      return rewardsSchema.parse(data);
    },
  });
}

export async function manageRewards(action: string, input: Record<string, unknown> = {}) {
  const { data, error } = await supabase.rpc("admin_rewards", {
    _action: action, _input: JSON.parse(JSON.stringify(input)),
  });
  if (error) throw new Error(error.message);
  return adminSchema.parse(data);
}

export function useAdminRewards(enabled: boolean) {
  return useQuery({ queryKey: ["admin-rewards"], enabled, queryFn: () => manageRewards("overview") });
}

export function useRewardHistory(userId: string, offset: number) {
  return useQuery({ queryKey: ["reward-history", userId, offset], enabled: Boolean(userId), queryFn: async () => {
    const { data, error } = await supabase.rpc("get_reward_history", { _user_id: userId, _offset: offset });
    if (error) throw new Error(error.message);
    return z.object({ transactions: z.array(transactionSchema), total: z.coerce.number() }).parse(data);
  } });
}

export function rewardIsAvailable(option: RewardOption, balance: number, bookingValue: number) {
  return option.points > 0 && option.discount > 0 && balance >= option.points && bookingValue >= option.discount;
}