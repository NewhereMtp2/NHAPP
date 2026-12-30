import { Navigate, useLocation } from "react-router";

// Sign-up lives on the home page (ADR-112). Kept so links already shared (/register?utm_source=…)
// still land on the form, with their parameters.
export default function RegisterRoute() {
  const { search } = useLocation();
  return <Navigate to={`/${search}`} replace />;
}
