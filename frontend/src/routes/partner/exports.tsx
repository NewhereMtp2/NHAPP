import { useOutletContext } from "react-router";

import { ExportsPanel } from "@/components/legal/exports-panel";
import type { PartnerOutletContext } from "@/routes/partner/layout";

export default function PartnerExportsRoute() {
  const { partner } = useOutletContext<PartnerOutletContext>();
  return <ExportsPanel partnerId={partner.id} />;
}
