import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";

export const growthTierSchema = z.object({
  id: z.string(),
  name: z.string(),
  min_completed: z.number(),
  min_repeat_bookings: z.number(),
  min_reviews: z.number(),
  min_rating: z.number(),
  benefits: z.array(z.string()),
});

const professionalCampaignSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  benefit_type: z.enum(["recognition", "promotional_eligibility"]),
  benefit: z.string(),
  eligible_categories: z.array(z.string()),
  minimum_completed_bookings: z.number(),
  minimum_repeat_bookings: z.number(),
  minimum_rating: z.number(),
  minimum_reviews: z.number(),
  starts_at: z.string(),
  ends_at: z.string(),
  active: z.boolean(),
  created_by: z.string(),
  created_at: z.string(),
  updated_at: z.string(),
});

const auditEntrySchema = z.object({
  id: z.string(),
  actor_id: z.string(),
  action: z.string(),
  reason: z.string(),
  details: z.unknown(),
  created_at: z.string(),
});

const settingsSchema = z.object({
  id: z.boolean().optional(),
  tiers: z.array(growthTierSchema),
  default_commission_rate: z.coerce.number(),
  category_commission_rates: z.record(z.string(), z.coerce.number()),
  updated_by: z.string().nullable().optional(),
  updated_at: z.string().nullable().optional(),
});

const businessSettingsSchema = z.object({
  settings: settingsSchema,
  campaigns: z.array(professionalCampaignSchema),
  audit: z.array(auditEntrySchema),
});

const professionalMetricsSchema = z.object({
  completed_bookings_all_time: z.number(),
  pending_bookings: z.number(),
  active_bookings: z.number(),
  cancelled_bookings: z.number(),
  rejected_bookings: z.number(),
  repeat_customers: z.number(),
  repeat_bookings_all_time: z.number(),
  average_rating: z.number(),
  review_count: z.number(),
  period_completed_bookings: z.number(),
  gross_service_value: z.number(),
  platform_commission: z.number(),
  estimated_net_before_settlement: z.number(),
  commission_data_incomplete_count: z.number(),
  period_from: z.string(),
  period_to: z.string(),
});

const professionalGrowthSchema = z.object({
  professional_id: z.string(),
  verification_status: z.string(),
  tier: growthTierSchema.nullable(),
  next_tier: growthTierSchema.nullable(),
  metrics: professionalMetricsSchema,
  monthly: z.array(z.object({
    month: z.string(),
    completed_bookings: z.number(),
    repeat_bookings: z.number(),
    service_value: z.number(),
    platform_commission: z.number(),
  })),
  eligible_campaigns: z.array(z.object({
    id: z.string(),
    name: z.string(),
    description: z.string(),
    benefit_type: z.enum(["recognition", "promotional_eligibility"]),
    benefit: z.string(),
    ends_at: z.string(),
  })),
});

const businessAnalyticsSchema = z.object({
  period_from: z.string(),
  period_to: z.string(),
  registered_customers: z.number(),
  registered_professionals: z.number(),
  verified_professionals: z.number(),
  active_professionals: z.number(),
  completed_bookings: z.number(),
  cancelled_bookings: z.number(),
  pending_bookings: z.number(),
  first_time_customers: z.number(),
  returning_customers: z.number(),
  repeat_customers_in_period: z.number(),
  repeat_bookings: z.number(),
  repeat_booking_rate: z.number(),
  repeat_booking_value: z.number(),
  platform_commission: z.number(),
  commission_data_incomplete_count: z.number(),
  loyalty_points_issued: z.number(),
  loyalty_points_redeemed: z.number(),
  active_customer_reward_campaigns: z.number(),
  active_professional_growth_campaigns: z.number(),
  monthly: z.array(z.object({
    month: z.string(),
    completed_bookings: z.number(),
    repeat_bookings: z.number(),
    platform_commission: z.number(),
  })),
  category_breakdown: z.array(z.object({
    category: z.string(),
    completed_bookings: z.number(),
    repeat_bookings: z.number(),
    repeat_service_value: z.number(),
  })),
  top_repeat_professionals: z.array(z.object({
    professional_id: z.string(),
    name: z.string(),
    repeat_bookings: z.number(),
  })),
  tier_names: z.array(z.object({ id: z.string(), name: z.string() })),
});

export type GrowthTier = z.infer<typeof growthTierSchema>;
export type ProfessionalGrowth = z.infer<typeof professionalGrowthSchema>;
export type GrowthSettings = z.infer<typeof settingsSchema>;
export type GrowthCampaign = z.infer<typeof professionalCampaignSchema>;
export type BusinessGrowthSettings = z.infer<typeof businessSettingsSchema>;
export type BusinessGrowthAnalytics = z.infer<typeof businessAnalyticsSchema>;

export function useMyProfessionalGrowth(professionalId: string | undefined, from: string, to: string) {
  return useQuery({
    queryKey: ["professional-growth", professionalId, from, to],
    enabled: Boolean(professionalId),
    queryFn: async () => {
      if (!professionalId) throw new Error("Professional profile is required");
      const { data, error } = await supabase.rpc("get_my_professional_growth", { _from: from, _to: to });
      if (error) throw error;
      return professionalGrowthSchema.parse(data);
    },
  });
}

export function useBusinessGrowthSettings(enabled: boolean) {
  return useQuery({
    queryKey: ["business-growth-settings"],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_business_growth_settings");
      if (error) throw error;
      return businessSettingsSchema.parse(data);
    },
  });
}

export function useBusinessGrowthAnalytics(from: string, to: string, enabled: boolean) {
  return useQuery({
    queryKey: ["business-growth-analytics", from, to],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_business_growth_report", { _from: from, _to: to });
      if (error) throw error;
      return businessAnalyticsSchema.parse(data);
    },
  });
}

export async function manageBusinessGrowth(action: "settings" | "campaign", input: Record<string, unknown>) {
  const safeInput = JSON.parse(JSON.stringify(input)) as Json;
  const { data, error } = await supabase.rpc("manage_business_growth", { _action: action, _input: safeInput });
  if (error) throw new Error(error.message);
  return businessSettingsSchema.parse(data);
}