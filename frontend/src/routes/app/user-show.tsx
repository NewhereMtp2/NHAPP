import { Link, useParams } from "react-router";

import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { UserAvatar } from "@/components/ui/user-avatar";
import { useTranslation } from "@/i18n";
import { errorMessage } from "@/lib/errors";
import { usePublicUser } from "@/lib/queries";
import { useCategoryLabel } from "@/lib/use-category-label";

// Public member profile page (ADR-024): name, avatar, bio + interests. Contact details stay
// private (revealed only through a match).
export default function UserShowRoute() {
  const { t } = useTranslation();
  const categoryLabel = useCategoryLabel();
  const { id = "" } = useParams();
  const user = usePublicUser(id);

  if (user.isLoading)
    return <Skeleton className="h-40 w-full rounded-xl" />;
  if (user.error || !user.data)
    return (
      <div className="space-y-3">
        <p className="text-sm text-destructive">
          {user.error ? errorMessage(user.error) : t("error.user_not_found")}
        </p>
        <Link to="/app" className="text-sm text-brand-ink hover:underline">
          {t("event.detail.back")}
        </Link>
      </div>
    );

  const u = user.data;
  const tags = [
    ...u.preferred_category_slugs.map(categoryLabel),
    ...u.interests,
  ];

  return (
    <div className="space-y-4">
      <Link to="/app" className="text-sm text-brand-ink hover:underline">
        {t("event.detail.back")}
      </Link>
      <Card className="space-y-4 p-5 shadow-sm">
        <div className="flex items-center gap-4">
          <UserAvatar name={u.display_name} src={u.avatar_url} className="size-20" />
          <h1 className="font-serif text-3xl leading-none">{u.display_name}</h1>
        </div>
        {u.bio && (
          <p className="whitespace-pre-line text-sm text-foreground/90">{u.bio}</p>
        )}
        {tags.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {tags.map((tag) => (
              <Badge key={tag} variant="secondary" className="font-normal">
                {tag}
              </Badge>
            ))}
          </div>
        )}
        <p className="text-xs text-muted-foreground">
          {t("user.contactPrivate")}
        </p>
      </Card>
    </div>
  );
}
