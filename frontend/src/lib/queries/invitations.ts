import { useQuery } from "@tanstack/react-query";

import { apiFetch } from "@/lib/api";

import { qk } from "./keys";

export interface InvitationInfo {
  partner_name: string;
  email: string | null;
  role: string;
  status: string;
  expired: boolean;
}

export function useInvitation(token: string) {
  return useQuery({
    queryKey: qk.invitation(token),
    queryFn: () => apiFetch<InvitationInfo>(`/partner/invitations/${token}`),
    enabled: Boolean(token),
    retry: false,
  });
}
