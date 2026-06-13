import { useQuery } from "@tanstack/react-query";

import { apiFetch } from "@/lib/api";
import type { Schemas } from "@/lib/api-schemas";

import { qk } from "./keys";

export type PartnerCtx = Schemas["PartnerContext"];

export function usePartnerContext() {
  return useQuery({
    queryKey: qk.partnerContext,
    queryFn: () => apiFetch<PartnerCtx[]>("/partner/context"),
  });
}
