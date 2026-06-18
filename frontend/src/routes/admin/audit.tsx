import { ActivityFeed } from "@/components/admin/activity-feed";

// Admin activity feed (ADR-068): coarse business events, derived on read. Admin actions
// (admin_audit_logs) are one type among others in the feed.
export default function AdminActivityRoute() {
  return <ActivityFeed />;
}
