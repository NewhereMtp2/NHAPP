import { useQuery } from "@tanstack/react-query";

import { apiFetch } from "@/lib/api";
import type { Schemas } from "@/lib/api-schemas";

import { qk } from "./keys";

export type InvitationInfo = Schemas["InvitationInfo"];

export function useInvitation(token: string) {
  return useQuery({
    queryKey: qk.invitation(token),
    queryFn: () => apiFetch<InvitationInfo>(`/partner/invitations/${token}`),
    enabled: Boolean(token),
    retry: false,
  });
}
