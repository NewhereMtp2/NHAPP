ok maintenant je vais te bosser toute la nuit, il faut designer l'ui utilisateur :
    1) "découvrir", dans les events recommandés il faut pouvoir s'inscrire et voir la page de détail des events
      - quand on s'inscrit sur n'importe quel event gratuit ou payant, il faut optin pour participer aux matchs ET etre visible sur la liste des evenements
      - je pense que la partie "events" sans recommandations (cad juste fetch de l'api) il faut le passer dans "inscriptions" (et changer le wording en evenement)
         - ensuite il faut un tab par exemple avec
           - mes inscriptions
           - trouver des évenements (avec des filtrages divers (catégories, date, gratuit/payant etc))
  
    2) sur le profil il faut que l'user :
      - puisse choisir ses centres d'intérets statiques (catégories) (il peut en selectionner autant qu'il veut (utilisés pour le matching BGE) 
      - il faut peut etre une partie création de catégories dans le backoffice admin?
      - rentrer des centres d'intérets (sorte de tags) qui seront utilisés pour le matching BGE
      - puisse mettre son avatar, et l'avatar doit etre utilisé dans les matchs et dans la liste des inscrits sur un event
      - il faut qu'un user puisse voir la liste des inscrits (avec leurs avatarts) 

   3) Matchs
      - sur http://localhost:5273/app/match/bcbf28e6-15a7-404a-b10a-0861b643f8cd  il faut changer le wording "demande envoyée" => fait
        - il faut afficher l'event lié pour contextualiser
   4) events/show
      - en tant qu'user quand on va sur un event il faut un peu mieux styliser (et mettre l'image en banner avec cover resize)

  5) Offre
    1) sur la création d'offre 
       1) il faut pouvoir mettre le % de réduction sur "promo locale"
       2) (ou) il faut pouvoir rentrer un cadeau offert (un croissant gratuit par exemple)
       3) en date de fin on peut mettre "pas de date de fin"
       4) il faut pouvoir mettre une photo sur une offre
     2)  il faut faire la partie "je valide l'offre" et afficher un écran résumé avec le nombre de fois que l'offre a été utilisée (promo locale)
          - il faut un bouton "j'ai utilisé l'offre" (pour incrémenter le nombre de fois qu'elle est utilisée par l'user en database)
  
