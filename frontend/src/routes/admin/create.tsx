import { WizardPage } from "@/components/offers/wizard/wizard-page";
import { useAdminPartners } from "@/lib/queries";

// The same wizard as partners (ADR-102), for New Here's own offers or on a partner's behalf.
// Admin content is published directly (ADR-072).
export default function AdminCreateRoute() {
  const partners = useAdminPartners();
  return (
    <WizardPage
      partnerId={null}
      moderated={false}
      partners={(partners.data?.items ?? [])
        .filter((p) => p.status !== "suspended")
        .map((p) => ({ id: p.id, name: p.name }))}
    />
  );
}
