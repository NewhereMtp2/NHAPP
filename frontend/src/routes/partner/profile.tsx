import { useOutletContext } from "react-router";
import { toast } from "sonner";

import { PartnerDocuments } from "@/components/legal/partner-documents";
import { PartnerProfileForm } from "@/components/partners/partner-profile-form";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useTranslation } from "@/i18n";
import { errorMessage } from "@/lib/errors";
import {
  usePartnerProfile,
  useUpdatePartnerProfile,
  useUploadPartnerLogo,
} from "@/lib/queries";
import type { PartnerOutletContext } from "@/routes/partner/layout";

// Partner public profile (partner.md): logo, description, address, website, social links. The
// form itself is shared with the admin edit dialog (components/partners/partner-profile-form).
export default function PartnerProfileRoute() {
  const { t } = useTranslation();
  const { partner } = useOutletContext<PartnerOutletContext>();
  const profile = usePartnerProfile(partner.id);
  const update = useUpdatePartnerProfile(partner.id);
  const uploadLogo = useUploadPartnerLogo(partner.id);

  const p = profile.data;

  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <h2 className="font-serif text-2xl">{t("partner.profile.title")}</h2>
        <p className="max-w-prose text-sm text-muted-foreground">
          {t("partner.profile.detail")}
        </p>
      </div>
      {!p ? (
        <div className="space-y-2">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      ) : (
        <Card className="space-y-4 p-4 shadow-sm">
          <PartnerProfileForm
            profile={p}
            submitting={update.isPending}
            uploadingLogo={uploadLogo.isPending}
            onLogoChange={(file) =>
              uploadLogo.mutate(file, {
                onSuccess: () => toast.success(t("partner.profile.logoSaved")),
                onError: (err) => toast.error(errorMessage(err)),
              })
            }
            onSubmit={(values) =>
              update.mutate(values, {
                onSuccess: () => toast.success(t("partner.profile.saved")),
                onError: (err) => toast.error(errorMessage(err)),
              })
            }
          />
        </Card>
      )}
      <PartnerDocuments partnerId={partner.id} />
    </div>
  );
}
