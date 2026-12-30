import { Navigate, useLocation } from "react-router";

import { partnerRef } from "@/lib/partner-ref";

// `/join?ref=CODE` (ADR-111): the partner link shown in the admin. Lot 1 only remembers the code
// and opens the signup (home page, ADR-112); attribution at signup (30 days on the device, manual entry) is lot 3.
export default function JoinRoute() {
  const { search } = useLocation();
  partnerRef(search);
  return <Navigate to={`/${search}`} replace />;
}
