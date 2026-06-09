import { useEffect } from "react";
import { Link } from "react-router";

import { Button } from "@/components/ui/button";
import { track } from "@/lib/analytics";

export default function Home() {
  useEffect(() => {
    track("home_viewed");
  }, []);

  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col items-center justify-center gap-6 p-6 text-center">
      <h1 className="text-3xl font-bold tracking-tight">NewHere</h1>
      <p className="text-muted-foreground">
        Découvrez les événements près de chez vous, rencontrez du monde, profitez des offres
        partenaires.
      </p>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <Button asChild>
          <Link to="/app">Entrer dans l'app</Link>
        </Button>
        <Button asChild variant="outline">
          <Link to="/partner">Espace partenaire</Link>
        </Button>
        <Button asChild variant="ghost">
          <Link to="/admin">Admin</Link>
        </Button>
      </div>
    </main>
  );
}
