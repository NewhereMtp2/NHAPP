import { useQuery } from "@tanstack/react-query";

import { apiFetch } from "@/lib/api";

import { qk } from "./keys";

export interface PartnerCtx {
  id: string;
  name: string;
  city_id: string;
  organization_id: string;
  role: string;
}

export function usePartnerContext() {
  return useQuery({
    queryKey: qk.partnerContext,
    queryFn: () => apiFetch<PartnerCtx[]>("/partner/context"),
  });
}
