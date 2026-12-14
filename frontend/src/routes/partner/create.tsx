import { useOutletContext } from "react-router";

import { WizardPage } from "@/components/offers/wizard/wizard-page";
import type { PartnerOutletContext } from "@/routes/partner/layout";

// « Créer une offre » (ADR-102): the five-step wizard for every kind of offer.
export default function PartnerCreateRoute() {
  const { partner } = useOutletContext<PartnerOutletContext>();
  return <WizardPage partnerId={partner.id} moderated />;
}
