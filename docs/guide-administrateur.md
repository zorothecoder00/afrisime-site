# Guide de l'administrateur AfriSime

Ce guide sert de support de formation pour l'équipe qui gère le site. Il est aussi consultable dans le back-office (lien « Aide » en haut de chaque page).

## 1. Se connecter au back-office

1. Ouvrez `/compte/connexion` et connectez-vous avec votre e-mail et votre mot de passe.
2. **Première connexion :** la double authentification est obligatoire pour l'équipe. Installez une application d'authentification (Google Authenticator, Microsoft Authenticator, 2FAS…), scannez le QR code affiché, saisissez le code à 6 chiffres. **Conservez les codes de secours** dans un endroit sûr.
3. Si un super administrateur vous a créé un compte ou réinitialisé votre mot de passe, changez le mot de passe provisoire dans « Mot de passe & 2FA » (lien en haut du back-office, page « Sécurité du compte »).
4. Le back-office est à l'adresse `/admin`. Chaque rôle ne voit que les rubriques qui le concernent.

| Rôle | Rubriques |
| --- | --- |
| Super administrateur | Tout, dans tous les pays, dont Clients & équipe (rôles, pays de l'équipe, blocages, réinitialisation des mots de passe et de la 2FA), Paramètres (identité, coordonnées), Journal |
| Administrateur web | Contenus (publication), Textes du site, FAQ, Programmes & projets, Catalogue (catégories et marques), Médias, SEO & menus, Rapports |
| E-commerce manager | Commandes, Catalogue (dont types de prix), Promotions, Médias, Paramètres (livraison, paiement), Rapports |
| Commercial B2B | Leads, validation des comptes pro, Rapports |
| Service client | Commandes, Leads (contact, réclamations), FAQ |
| Éditeur | Contenus (brouillons à faire valider) |
| Analyste | Lecture seule, Rapports |

Chaque membre de l'équipe peut être rattaché à un ou plusieurs des 54 pays d'Afrique : il ne voit alors que les commandes, leads, clients et chiffres de ces pays. En haut du back-office, « Pays : … » indique les pays affichés (sélecteur pour qui en a plusieurs). Détails : 5. Gérer le catalogue › Pays.

Toutes les actions sensibles (connexion, changement de statut, publication, suppression, export…) sont enregistrées dans le **Journal**.

## 2. Traiter les commandes

**Commandes** liste toutes les commandes ; filtrez par statut, cherchez par numéro, nom ou téléphone.

- **En attente de paiement** : le client a choisi Mobile Money ou carte et n'a pas encore payé. Dès que le prestataire confirme le paiement, la commande passe seule à **Confirmée**. Sans paiement sous 24 h, elle est annulée automatiquement (à la tâche planifiée de la nuit suivante) et son stock est rendu.
- **À valider** : le client a choisi un type de prix « à valider » (ex. prix à crédit, voir 5). Il n'a rien payé. Appelez-le pour convenir des conditions (dossier, échéancier…), puis passez la commande en **Confirmée** (ou **Annulée**). Elle n'est ni transmise à AfriGes ni annulée automatiquement tant qu'elle est à valider.
- **Confirmée** : payée en ligne, payable à la livraison ou validée par l'équipe. Si elle est du **Togo**, elle est transmise à **AfriGes** (voir « Commandes et AfriGes » ci-dessous).
- Faites avancer la commande : **En préparation › Expédiée › Livrée**. À chaque étape, le client est prévenu (e-mail, SMS/WhatsApp selon les prestataires configurés).
- Une commande peut être **annulée** tant qu'elle n'est pas expédiée. Le client peut lui-même annuler tant que la préparation n'a pas commencé et qu'il n'a pas payé ; une commande déjà payée et annulée doit être remboursée (le journal le signale).
- La fiche commande montre l'historique, les paiements et les notifications envoyées. « Vérifier auprès du prestataire » relit l'état d'un paiement resté en attente.
- « Envoyer à AfriGes » : si AfriGes était indisponible (badge « ERP en attente »). La tâche planifiée de la nuit le fait aussi automatiquement.
- **Exporter** : Rapports › « Exporter les commandes (CSV) » (ouvrable dans Excel).

### Commandes et AfriGes

AfriGes est le logiciel de gestion de l'entreprise (stocks, dépôts, ventes, livraisons). Les commandes en ligne du Togo y sont traitées comme les autres commandes clients.

1. **Envoi** : une commande **confirmée** du Togo part toute seule dans AfriGes. Elle y devient un **bon de commande client** `WEB-<numéro du site>` (ex. `WEB-AFS-20261210-AB12CD`), **à valider**, au dépôt central. Le client est retrouvé par son téléphone, ou créé. La signature du client est remplacée par « Acceptation en ligne des CGV ».
2. **Dans AfriGes** : l'administrateur ou le responsable du point de vente valide la commande (ou la rejette), puis magasinier et livreur suivent le circuit habituel : bon de sortie, préparation, livraison.
3. **Retour sur le site** : chaque étape revient toute seule sur la commande du site, et le client est prévenu.

| Dans AfriGes | Sur le site |
|---|---|
| Validée | Confirmée |
| En préparation | En préparation |
| Livrée (bon de sortie validé, marchandise partie) | Expédiée |
| Clôturée (réception confirmée) | Livrée |
| Rejetée ou annulée | Annulée (avec le motif du rejet) |

- **Annulation sur le site** (par le client ou dans la fiche commande) d'une commande déjà transmise : elle est d'abord annulée dans AfriGes. C'est possible tant que son bon est **à valider** ; s'il est déjà validé ou en préparation, AfriGes refuse, la commande n'est pas annulée sur le site et l'équipe AfriGes est prévenue de contacter le client. Une commande annulée ou livrée sur le site ne change plus de statut, même si AfriGes en envoie un autre.

- **Articles** : chaque article est rattaché au produit AfriGes grâce à la **Réf. AfriGes** de son format (voir 5). Sans référence, il arrive en ligne « hors catalogue » : il faut l'associer à un produit dans AfriGes avant de valider la commande.
- **Gros** : la quantité arrive en pièces (un carton de 24 compte pour 24 pièces), au prix du palier atteint (voir 5).
- **Prix** : ceux payés par le client sur le site ; la remise d'un code promo est répartie sur les articles ; les frais de livraison figurent dans les notes du bon.
- **Autres pays que le Togo** (Bénin, Ghana et les 51 autres pays d'Afrique) : AfriGes ne gère que le Togo. Ces commandes ne sont pas transmises et se traitent entièrement sur le site (statuts à changer dans la fiche commande).
- **Commandes anciennes** : seules les commandes passées depuis la mise en service de la liaison partent automatiquement. Une commande plus ancienne peut être envoyée avec « Envoyer à AfriGes » sur sa fiche.
- Une commande envoyée deux fois n'est jamais créée deux fois dans AfriGes.

## 3. Suivre les demandes (leads)

Les formulaires du site (devis B2B, fournisseurs, partenaires, contact, réclamations, investisseurs, candidatures, newsletter) créent des **leads**.

- Les devis B2B et propositions fournisseurs sont **attribués automatiquement** au commercial le moins chargé ; contacts et réclamations au service client.
- Faites avancer chaque demande : **Nouveau › Qualifié › Devis envoyé › Négociation › Commande › Clôturé**, avec une note à chaque étape. Le délai de première réponse est mesuré dans Rapports.
- Les **documents joints** (liste de produits, RCCM, photos d'une réclamation) sont téléchargeables depuis la fiche ; ils ne sont jamais publics.
- **CRM AfriFlow** : chaque demande est aussi envoyée au CRM. Elle y devient un **contact** (retrouvé par téléphone ou e-mail, sinon créé), une **organisation** si une entreprise est indiquée, une **opportunité** pour les devis B2B, fournisseurs, partenaires et investisseurs, et un **message** reprenant tout le formulaire. Ces fiches sont attribuées au responsable commercial désigné pour le site. Le pays du visiteur est repris. Une demande non envoyée (CRM indisponible) repart avec la tâche de nuit ; la fiche du lead indique si elle est partie.

## 4. Valider un compte professionnel

Un client qui s'inscrit comme « professionnel » est **à valider**. Dans **Clients & équipe › Pros à valider**, vérifiez l'entreprise (appel, RCCM) puis cliquez **Valider le compte pro**. Le client voit alors les **prix pro** définis sur les produits, dans la boutique et au panier.

## 5. Gérer le catalogue

**Catalogue › Produits › Nouveau produit** (ou cliquez un produit) :

1. **Identité** : nom, référence (SKU unique), catégorie, marque (facultative), résumé, description.
2. **Formats et prix** : un **format** est une façon de vendre le produit, avec son propre prix (ex. pour du riz : « Sac 5 kg », « Sac 25 kg », « Sac 50 kg »). Chaque format a son **bloc** (« Format 1 », « Format 2 »…) ; « + Ajouter un format » en ajoute un, « Retirer ce format » le supprime. Dans chaque bloc :
   - **Le format** : *nom affiché au client* ; *identifiant* court sans espace (`25kg`), qui sert aux commandes (SKU du format = SKU produit + « - » + identifiant) ; *conditionnement* (sac, bouteille, carton…), qui sert au filtre « Format » de la boutique ; *poids d'un article* en kg, affiché sur la fiche produit.
   - **Réf. AfriGes** : tapez le nom ou le code du produit dans AfriGes et choisissez-le dans la liste proposée (nom, prix, stock). Ce lien permet à AfriGes de mettre à jour le prix et le stock du format, et de reconnaître l'article dans les commandes. Un format sans Réf. AfriGes garde les prix saisis ici et arrive « hors catalogue » dans AfriGes.
   - **Prix au Togo, pour un article** (FCFA) : *prix* ; *prix barré* = ancien prix affiché barré (promotion) ; *prix pro* = prix réservé aux comptes pro validés ; un champ par **type de prix** (ex. *Prix à crédit*), à laisser vide si le format n'est pas proposé à ce prix.
   - **Vente à l'unité ou en gros** : en boutique, le client choisit « À l'unité » ou « En gros » ; les prix affichés et ajoutés au panier suivent ce choix. (La vente au carton a été retirée.)
     - *Vente à l'unité* : « Le client peut commander de … à … pièces par commande » (vide : de 1 à 999).
     - *Vente en gros* (facultatif) : une **grille de paliers de prix**, une ligne par palier, avec ces colonnes :
       - **Palier** : numéro de la ligne.
       - **À partir de** : quantité minimum du palier, comptée dans son unité.
       - **Jusqu'à** : quantité maximum du palier (facultatif ; vide = jusqu'au palier suivant de la même unité, ou sans limite).
       - **Unité** : ce qui est vendu, pièce, carton, sac, paquet, bidon… (liste proposée, ou texte libre ; vide = pièce).
       - **Contient** : nombre de pièces dans une unité (ex. 24 pour un carton de 24 canettes ; 1 ou vide pour une pièce).
       - **Prix** : prix d'**une** unité, en FCFA (le prix d'un carton pour une ligne en cartons).
       - **Équivalent** : texte libre, par exemple « 1 palette » ou « demi-conteneur ».
       Exemple pour une canette : palier 1, à partir de 1, jusqu'à 9, carton, contient 24, 7 800 FCFA ; palier 2, à partir de 10, carton, contient 24, 7 200 FCFA, équivalent « 1 palette ».
       « + Ajouter un palier de prix » ajoute une ligne (6 maximum). Le cadre **« Ce que paiera le client »** se met à jour pendant la saisie (ex. « de 1 à 9 cartons (carton de 24 pièces) : 7 800 FCFA par carton, soit 325 FCFA la pièce »). À l'enregistrement, le site vérifie : « À partir de » et prix remplis ; « Jusqu'à » au moins égal à « À partir de » ; même contenu pour tous les paliers d'une même unité ; paliers d'une même unité sans chevauchement ; prix en baisse quand la quantité augmente. Aucune ligne remplie = pas de vente en gros. Les paliers créés avant cette grille sont repris avec l'unité « pièce ».
       Côté boutique, en mode Gros, le client choisit **ce qu'il achète** (« Acheter en : Pièce · Carton de 24 pièces »), puis la quantité **dans cette unité** ; le prix est celui du palier atteint. La fiche affiche toute la grille (quantité, prix par unité, prix ramené à la pièce, équivalent). Dans AfriGes, la quantité arrive convertie en pièces (10 cartons de 24 = 240 pièces).
     - Si le Bénin ou le Ghana sont cochés, la grille a aussi une colonne de prix pour chacun, avec son drapeau (Bénin : vide = prix du Togo ; Ghana : vide = prix du Togo converti en cedis).
     Quantités vides = de 1 à 999. Le prix pro et les types de prix ne s'appliquent qu'à l'unité. Au panier, la quantité est ramenée dans les limites et le prix de gros suit le palier atteint. Dans les commandes, le SKU d'une ligne en gros se termine par « -GROS ».
   - **Prix au Bénin et au Ghana** : blocs affichés seulement si ces pays sont cochés dans *Pays de vente* (voir « Pays » plus bas).
   Côté client : en mode Gros, la fiche produit propose « Acheter en : » (pièce, carton…) si le format a plusieurs unités, affiche « prix de gros, par carton » (ou par pièce, par sac…) et la grille des paliers ; le palier atteint par la quantité choisie est mis en avant et le prix suit la quantité. Les remises (prix barrés) et la fourchette des prix à l'unité n'y apparaissent pas. Un format sans palier affiche « Ce format n'est pas vendu en gros ».
3. **Photos** : JPG/PNG/WebP jusqu'à 8 Mo ; elles sont automatiquement redimensionnées et converties en WebP. La première est la photo principale. Renseignez le texte alternatif (accessibilité et référencement).
   **Vidéos** (bloc sous les photos) : présentation, démonstration, recette… Envoyez un fichier MP4 ou WebM (4 Mo maximum) ou collez un lien YouTube ou Vimeo, avec un titre facultatif ; 6 vidéos maximum. Elles s'affichent sur la fiche du produit, dans la boutique (rubrique « Vidéos », sous la description). « Retirer » enlève une vidéo de la fiche.
4. **Publication** : « Visible sur le site », statut (Disponible, Sur commande, Temporairement indisponible, Sur devis), stock, badges, et **pays de vente** (au moins un : Togo, Bénin, Ghana, ou l'un des 51 autres pays d'Afrique de la rubrique « Autres pays d'Afrique »).
5. **SEO** : titre et description pour Google (facultatif).

**En boutique**, chaque carte liste jusqu'à 3 formats séparés par « · » (au-delà : « … »). Une **bande du panier** reste fixée en bas de l'écran (boutique et fiches produit) : nombre d'articles, total, « Voir le panier » et « Commander ».

Les modifications sont visibles sur le site **en moins d'une minute** (photos comprises : les pages de la boutique sont retirées du cache dès l'enregistrement). Changer l'adresse d'un produit crée automatiquement une redirection depuis l'ancienne. Pour retirer un produit temporairement, décochez « Visible sur le site » plutôt que de le supprimer.

**Catégories** et **Marques** (super administrateur, e-commerce manager, administrateur web) : ajout, modification, suppression ; nom, ordre d'affichage, couleur, icône et image (catégories), logo (marques). L'image ou le logo peut être remplacé ou retiré (« Retirer »). Une catégorie peut être rangée dans un **rayon principal** (catégorie parente) : c'est une **sous-catégorie** (ex. Épicerie › Riz), sur un seul niveau. Dans la boutique, les pastilles de rayon montrent les rayons principaux, chaque rayon affiche aussi les produits de ses sous-catégories, et le filtre Catégories les présente en arborescence. Une catégorie utilisée par des produits ne peut pas être supprimée, ni un rayon qui a des sous-catégories. Les **marques** sont les vôtres : le site n'en fournit aucune. Supprimer une marque la retire des produits qui l'utilisent (ils restent en vente, sans marque). Tant qu'aucune marque n'existe, le bloc « Nos marques » de l'accueil et le filtre Marques de la boutique sont masqués.

**Types de prix** (super administrateur, e-commerce manager) : prix proposés en plus du prix normal, par exemple **Prix à crédit** ou **Prix de gros**. Pour chaque type :

- **Visible par** : tout le monde, les clients connectés ou les comptes pro validés ;
- **Conditions affichées au client** : texte court sur la fiche produit et à la commande (ex. « 3 mensualités après étude du dossier ») ;
- **Commande à valider par l'équipe** : le client ne paie pas en ligne ; la commande arrive **À valider** (voir 2). À cocher pour le crédit ;
- **Actif** (décoché : le type n'est plus proposé, ses prix sont gardés) et **ordre d'affichage** : 1 = en premier. Il range les types de prix entre eux sur la fiche produit, dans le choix proposé à la commande et dans les champs de prix de la fiche produit du back-office.

Les montants se saisissent ensuite dans chaque produit (colonne du type dans *Formats et prix*). Sur la fiche produit, le client voit les prix des types qui lui sont ouverts. À la commande, il choisit le type de prix si **tous** les articles de son panier ont ce prix ; le total est recalculé par le serveur. Le type choisi figure sur la commande, dans les e-mails et dans l'export CSV. Supprimer un type retire ses prix du site (les commandes passées gardent son nom).

**Ce qu'AfriGes met à jour** (chaque heure, pour les formats qui ont une Réf. AfriGes) :

| Mis à jour par AfriGes | Toujours saisi ici, par l'équipe du site |
|---|---|
| Prix à l'unité (colonne « Prix ») du Togo | Prix barré, prix pro, types de prix (crédit…) |
| Stock du format, en pièces (stock du dépôt central, moins les commandes du site pas encore expédiées) ; le stock du produit est la somme de ses formats | Paliers de prix de gros |
| Produit « temporairement indisponible » à stock 0, de nouveau disponible au retour du stock | Quantités min / max |
| | Prix du Bénin et du Ghana |

Une modification du prix à l'unité faite ici est donc remplacée le lendemain par celui d'AfriGes : changez-le dans AfriGes. Quand le prix à l'unité change, vérifiez que les paliers de gros restent cohérents. Le prix barré ou le prix pro qui ne serait plus cohérent avec le nouveau prix est retiré automatiquement.

**Stock et disponibilité** (formats avec un stock connu, c'est-à-dire reliés à AfriGes, ou produit à un seul format avec un stock saisi) :

- **Fiche produit** : la disponibilité suit le **format choisi** : « Ce format est épuisé », « Plus que 8 en stock », ou « En stock, prêt à être livré ». La quantité ne peut pas dépasser le stock ; un carton de 24 en prend 24 pièces. Les boutons d'achat se désactivent si le stock ne suffit pas.
- **Panier et commande** : une quantité supérieure au stock est ramenée au maximum disponible (« plus que 12 disponibles, quantité ajustée »), ou l'article est retiré s'il n'en reste pas assez.
- **Commande enregistrée** (à payer en ligne, à valider ou payable à la livraison) : son stock est **déduit aussitôt** sur le site, et la commande est refusée si un article vient de partir (deux clients ne peuvent pas acheter la dernière pièce). Une commande **annulée** avant expédition le rend, y compris une commande en ligne restée impayée 24 h (annulée automatiquement). À la synchro AfriGes suivante, le stock reçu est diminué des commandes du site pas encore expédiées (AfriGes ne les sort du dépôt qu'à la validation du bon de sortie).
- Un produit « Sur commande » n'est pas limité par le stock. À 0, un produit disponible passe « Temporairement indisponible » ; il redevient disponible quand le stock revient.
- **Synchro** : chaque heure (GitHub Actions) et chaque nuit (Vercel). L'offre gratuite de Vercel n'autorise qu'une tâche planifiée par jour, d'où le relais horaire par GitHub.

### Pays : les 54 pays d'Afrique

La boutique vend dans les **54 pays d'Afrique**. Le Togo, le Bénin et le Ghana ont leurs prix et leurs réglages propres ; les **51 autres pays** vendent **dans leur monnaie** (naira, shilling, rand, dirham…) : les prix du Togo y sont **convertis automatiquement** au taux de **Paramètres › Devises**, puis arrondis à 3 chiffres (1 234 → 1 230). Les pays du franc CFA (UEMOA et CEMAC) gardent les prix du Togo, sans conversion. Ils ont une livraison et un paiement par défaut (voir 9. Paramètres). Le paiement en ligne (Mobile Money, carte) n'est proposé qu'au Togo et au Bénin.

La boutique est filtrée par pays. Le visiteur voit le pays de sa connexion (Togo par défaut) et peut en changer librement avec le sélecteur de l'en-tête (**drapeau** du pays, à côté du compte) : une liste des 54 pays par région, avec la monnaie de chacun et une recherche ; son choix est mémorisé. Le même panneau propose la **langue** du site : français, anglais, portugais, espagnol, arabe ou swahili. Hors français, la page est **traduite automatiquement** par Google Traduction (menus, produits, articles, y compris ceux ajoutés plus tard) ; ces traductions peuvent être approximatives, et le back-office reste en français. Il ne voit que les produits vendus dans ce pays, à leurs prix et dans leur monnaie, et commande avec la livraison et les moyens de paiement du pays. Un produit non vendu dans son pays le renvoie à la boutique avec la liste des pays où il est disponible. Chaque pays a son propre panier.

- **Pays de vente** (carte Publication de la fiche produit) : Togo, Bénin et Ghana en tête, puis la rubrique repliable **« Autres pays d'Afrique »**, rangés par région, avec « Tout cocher » et « Tout décocher ». Les produits existants sont vendus au Togo uniquement tant que rien d'autre n'est coché.
- **Prix** : le bloc « Prix au Togo » de chaque format donne les prix du **Togo**. Cocher Bénin ou Ghana fait apparaître, dans chaque format, un bloc pour ce pays (prix d'un article, prix barré) et une colonne par pays dans les paliers de gros.
  - *Bénin* (FCFA) : facultatif ; sans prix saisi, ce sont ceux du Togo.
  - *Ghana* (**cedis**, ex. `25,50`) : facultatif ; sans prix, ceux du Togo sont **convertis automatiquement** en cedis au taux du jour (format, prix barré, paliers de gros, types de prix). Un prix saisi passe devant le prix converti.
  - Quantités min / max et paliers (nombre de pièces) : ceux du Togo. Prix pro et types de prix (crédit…) : Togo, et Bénin sans prix propre.
- **Commandes** : chaque commande garde son pays et sa monnaie (drapeau du pays dans la liste, montants dans la monnaie du pays : FCFA, GH₵, ₦, KSh…). Seules les commandes du Togo sont transmises à AfriGes (voir 2).
- **Codes promo** : chaque code a sa monnaie et ses pays (voir 6. Promotions).
- **Textes, articles et campagnes** : communs à tous les pays.
- **Équipe rattachée à ses pays** : dans **Clients & équipe**, chaque membre de l'équipe a des cases *Pays* (à la création ou sur sa ligne) ; aucune cochée = tous les pays. Il ne voit alors que les **commandes**, **leads**, **clients**, **paniers abandonnés** et **chiffres** de ses pays ; une fiche d'un autre pays lui est refusée. Le super administrateur voit toujours tous les pays. Changer les pays d'un compte ferme ses sessions.
- **Sélecteur de pays du back-office** (en haut, à côté du nom) : pour qui a plusieurs pays, « Tous mes pays » ou un seul pays ; le choix est mémorisé et s'applique à toutes les rubriques (commandes, export CSV, leads, clients, tableau de bord, rapports).
- **Tableau de bord et Rapports** : montants séparés par monnaie (« 12 500 FCFA · 50,00 GH₵ · 4 100 ₦ » ; le franc CFA de la CEMAC est suivi de « (CEMAC) ») ; meilleures ventes, ventes par jour et paniers abandonnés dans la monnaie du pays. L'export CSV des commandes a les colonnes *Pays* et *Monnaie* (code ISO : XOF, GHS, NGN… ; monnaies à centimes, comme le cedi, le rand ou le dirham, avec deux décimales).
- **Leads et clients** : le pays du visiteur est enregistré avec chaque demande et chaque compte créé (drapeau du pays dans les listes). Les leads sont attribués automatiquement à un membre de l'équipe rattaché à leur pays (ou à tous les pays).

### Catalogue des 54 pays d'Afrique

Le catalogue AfriSime couvre les **54 pays d'Afrique** (produits locaux, spécialités nationales et produits importés). Chaque produit garde la liste des pays où il est disponible :

- **Pays de vente** : les pays du catalogue où le produit est disponible sont aussi ceux où la boutique le vend. Un produit du Kenya est ainsi proposé aux visiteurs du Kenya, au prix du Togo en FCFA. Pour le vendre ailleurs (par exemple au Togo), cochez le pays dans sa fiche.
- **Catalogue › Produits** : filtre **Pays** (54 pays par région) et nombre de pays de chaque produit ; 50 produits par page.
- Les produits repris du catalogue PDF sont **« Sur commande »**, avec un seul format (« 1 kg », « Bouteille 1 L », « Sachet 250 g »…) et un **prix estimé** en FCFA (prix courants à Lomé), converti dans la monnaie de chaque pays.
- **Publication** : le 10 décembre 2026, les **152 produits** qui avaient déjà leur photo ont été **rendus visibles** ; les autres restent **masqués** et seront publiés au fur et à mesure qu'ils reçoivent leur photo. Pour les retrouver : Catalogue › Produits, filtre **Visibilité** (« En ligne » ou « Masqués »).
- Ces prix sont **indicatifs**, y compris pour les produits déjà visibles : vérifiez-les et corrigez-les dans la fiche (le statut « Sur commande » laisse le temps de confirmer chaque commande avec le client). Pour un produit encore masqué : contrôlez ses formats et ses prix (ou sa Réf. AfriGes), ses pays de vente et son statut, puis cochez « Visible sur le site ». Pour retirer un produit de la boutique, décochez « Visible sur le site » plutôt que de le supprimer. Leurs caractéristiques reprennent le catalogue : conditionnements courants, usage ou principaux pays fournisseurs, et « Spécialité de » pour les spécialités nationales.
- **Photos** : chaque produit a reçu, quand elle existait, une photo libre de droits trouvée sur **Wikimedia Commons**. Elles ont été choisies automatiquement : remplacez celles qui ne montrent pas le bon produit (retirez-la dans la fiche et envoyez la vôtre). Leur **auteur et leur licence** s'affichent sous la photo, sur la fiche du produit (« Crédit photo »), comme l'exigent ces licences : ne les retirez pas tant que la photo est utilisée. Une photo envoyée par l'équipe n'a pas de crédit.
- **Ce qui reste à faire pour les 51 nouveaux pays** :
  - leurs **zones de livraison** et **moyens de paiement** : Paramètres › Livraison et paiement › « Autre pays » ;
  - le **paiement en ligne** : FedaPay ne couvre que le Togo et le Bénin ; ailleurs, l'équipe confirme frais et paiement après la commande.
- **Commandes des nouveaux pays** : elles ne vont pas dans AfriGes (seul le Togo y est transmis) ; elles se traitent sur le site, comme celles du Bénin et du Ghana.

### Correspondance AfriGes (relier les produits en lot)

**Catalogue › Correspondance AfriGes** relie en une fois les formats qui n'ont pas encore de **Réf. AfriGes** au bon produit d'AfriGes. Utile pour les produits repris du catalogue des 54 pays.

1. Choisissez un **pays** (Togo par défaut) et, si besoin, une **catégorie** : la page liste 50 formats sans Réf. AfriGes par page.
2. Pour chacun, elle propose les produits AfriGes dont le **nom est le plus proche** (code, prix, stock et pourcentage de ressemblance), le plus ressemblant en premier. Les correspondances quasi certaines (90 % et plus) sont **cochées d'office**.
3. Vérifiez chaque proposition, choisissez-en une autre dans la liste si besoin, décochez les lignes douteuses, puis cliquez **Relier les lignes cochées**.
4. Chaque format relié prend la **Réf. AfriGes**, le **prix à l'unité** et le **stock** d'AfriGes (puis les suit chaque heure) ; « Format à préciser » prend le nom du produit AfriGes.
5. Le statut et la visibilité ne changent pas : ouvrez ensuite chaque produit, vérifiez-le, passez-le en « Disponible », cochez ses pays de vente et « Visible sur le site ».

Sans proposition (« Aucun produit AfriGes proche ») : le produit n'existe pas dans AfriGes, ou sous un nom très différent. Créez-le dans AfriGes, ou reliez-le à la main dans la fiche produit (champ Réf. AfriGes : tapez quelques lettres du nom pour voir les produits AfriGes, avec leur code, leur prix et leur stock).

### Produits du catalogue créés dans AfriGes (Togo)

Les **294 produits du catalogue vendus au Togo** ont aussi été créés dans **AfriGes** (codes `PRD-000026` à `PRD-000319`), avec le **même nom** que sur le site, une unité de vente et un **prix indicatif** (estimation des prix courants à Lomé). Ils y sont au statut **« En attente »** : ils ne sont pas vendables en caisse et leur prix n'est pas envoyé au site. Le fichier de relecture est `Documents\Catalogue_AfriGes_Togo_import.xlsx` (colonnes « Prix pour » et « Fiabilité du prix » ; les produits frais ont un prix très variable).

Pour mettre un de ces produits en vente, dans cet ordre :

1. **Dans AfriGes** : vérifiez le prix et l'unité, corrigez-les si besoin, puis passez le produit **« Actif »**.
2. **Sur le site, Catalogue › Correspondance AfriGes** (pays Togo) : les noms étant identiques, ces produits sortent à **100 %** et sont cochés d'office ; cliquez **Relier les lignes cochées**. Le format prend la Réf. AfriGes, puis le prix et le stock d'AfriGes (aussitôt pour un produit « Actif », sinon à la synchro qui suit sa validation).
3. **Dans la fiche du produit sur le site** : statut « Disponible », pays de vente, puis « Visible sur le site ».

Respectez l'ordre 1 puis 2 : tant qu'un produit est « En attente » dans AfriGes, la synchro envoie au site un stock de 0 ; relié et « Disponible », il passerait « Temporairement indisponible ».

Les autres pays du catalogue ne sont pas dans AfriGes, qui ne gère que le Togo : leurs prix se saisissent sur le site.

## 6. Promotions

- **Codes promo** : pourcentage ou montant, remise maximum, achat minimum, dates, nombre d'utilisations. Le code est vérifié par le serveur au panier et à la commande.
  **Valable** : « FCFA (UEMOA) : tous ses pays », « FCFA : Togo seulement », « FCFA : Bénin seulement », ou une monnaie (« Cedi ghanéen : Ghana », « Naira : Nigeria », « Franc CFA (CEMAC) : Cameroun, … »…). Les montants (valeur d'un code « Montant », remise maximum, achat minimum) sont dans cette monnaie (avec décimales pour les monnaies à centimes, ex. `5,50`). Un code en pourcentage dans une monnaie ne vaut que dans les pays de cette monnaie. Un code utilisé dans un autre pays est refusé avec le message « Ce code promo n'est pas valable au Ghana ». Pour une même offre dans plusieurs monnaies, créez un code par monnaie. La liste ne montre que les codes des pays visibles (sélecteur de pays du back-office).
- **Campagnes** : bloc « Offres du moment » de l'accueil, ou bandeau en haut de toutes les pages, avec dates de début et de fin. Elles sont communes à tous les pays, comme les textes du site et les articles.
- **Prix barrés** : sur chaque produit (voir 5). Ajoutez le badge « Promotion » pour qu'il apparaisse dans le filtre « En promotion ».

### Mise en forme des textes

Au-dessus des zones de texte long (texte des articles, description des produits, réponses de la FAQ, offres d'emploi, programmes et projets, mot de bienvenue), une **barre d'outils** comme dans un traitement de texte : **G** gras, *I* italique, <u>S</u> souligné, barré, intertitres (articles), liste à puces, liste numérotée, citation, lien. Sélectionnez le texte puis cliquez l'outil ; recliquez pour retirer le gras, l'italique, le souligné ou le barré. Raccourcis : Ctrl+B, Ctrl+I, Ctrl+U, Ctrl+K (lien), Ctrl+Z pour annuler. « Aperçu » montre le rendu tel qu'il apparaîtra sur le site. Dans **Textes du site**, les zones de texte (paragraphes d'en-tête, textes des formulaires, vision, mission, pied de page…) ainsi que le « Texte » des cartes (raisons, valeurs, engagements, activités, segments, étapes, partenariats, piliers…) ont une barre réduite : gras, italique, souligné, barré et lien ; le message affiché après l'envoi d'un formulaire et la description Google restent en texte simple.

Dans la zone, la mise en forme apparaît sous forme de petits repères (`**gras**`, `++souligné++`, `- liste`…) : c'est normal, ils sont remplacés par la mise en forme sur le site.

### Avis clients

Les clients **connectés** notent un produit de **1 à 5 étoiles**, avec un commentaire facultatif, depuis sa fiche dans la boutique (rubrique **Avis clients**, en bas de la fiche). Un client a un seul avis par produit, qu'il peut modifier ou retirer.

- **Achat vérifié** : si le client a commandé le produit (commande confirmée, en préparation, expédiée ou livrée), son avis est **publié directement**, avec la mention « Achat vérifié ».
- Sinon, l'avis attend votre validation dans **Avis clients** (menu du back-office ; le tableau de bord affiche le nombre d'avis à valider). **Publier** l'affiche, **Refuser** le masque (le client peut le modifier : il revient alors à valider), **Supprimer** l'efface. Un avis modifié repasse par les mêmes règles.
- Sur le site : la **note moyenne** (étoiles) sous le nom du produit et sur les cartes de la boutique ; sur la fiche, la note sur 5, la répartition par nombre d'étoiles et les avis publiés (prénom et initiale du client, date). Sans avis, les étoiles sont vides (« Pas encore d'avis »). La note est aussi transmise aux moteurs de recherche.
- Droits : super administrateur, e-commerce manager et service client.

## 7. Publier des contenus

**Contenus** gère les articles de la section Média (actualités, conseils, vidéos, événements, communiqués) (onglet **Articles & médias**) et les **pages légales** (onglet **Pages légales** : CGV, mentions légales, confidentialité, livraison & retours, cookies). Les textes des pages principales (accueil, Qui sommes-nous, B2B…) se modifient dans **Textes du site**, pas ici.

1. **Nouveau contenu** : type, titre, chapeau, texte. Mettez le texte en forme avec la barre d'outils (voir ci-dessous). Pour une image, copiez son « Code Markdown » depuis Médias.
2. **Image et vidéos** : *image de couverture*, et **vidéos** (fichier MP4 ou WebM de 4 Mo maximum, ou lien YouTube ou Vimeo ; 6 maximum), pour tous les types de contenus. Sur le site, chaque contenu de la page Média s'affiche avec **sa vidéo ou son image à gauche et le texte à droite** : la première vidéo si le contenu en a, sinon l'image de couverture. Sur la page du contenu, même disposition ; les autres vidéos suivent sous le texte. Un contenu de type *Vidéo* doit avoir au moins une vidéo. **Événement** : date et lieu.
3. **Prévisualiser** montre la page telle qu'elle sera publiée.
4. **Éditeur** : « Soumettre à validation ». **Administrateur web** : « Publier » ; avec une date future, la publication est **programmée**. « Retirer du site » repasse en brouillon.

## 8. Médias, FAQ, menus et SEO

- **Médias** : bibliothèque d'images et de vidéos, texte alternatif, code à copier. Une image ou une vidéo utilisée (produit, contenu, programme…) ne peut pas être supprimée.
- **FAQ** : questions par rubrique (générales, commande & paiement, livraison, professionnels, programmes & projets), ordre, publication. Une rubrique sans question publiée n'apparaît pas sur le site.
- **SEO & menus** : menu principal (liens et sous-menus), **redirections 301** (ancienne adresse › nouvelle), identifiant **Google Tag Manager** (mesure d'audience, chargée seulement après accord du visiteur) et code de vérification **Search Console**. Déclarez `/sitemap.xml` dans Search Console.

- **Médias** : réserve d'images. Une image n'apparaît sur le site qu'une fois utilisée (diaporama, produit, article, marque, catégorie, campagne) ; une image utilisée ne peut pas être supprimée.
- **Diaporamas** : plusieurs images affichées sur une page au choix (accueil, Qui sommes-nous, Activités, B2B, Programmes & Projets, Partenaires, Carrières, Investir), en **carrousel** (images côte à côte avec flèches) ou en **défilement automatique** (une grande image remplacée par la suivante). Réglez le délai entre deux images (2 à 20 s), l'ordre, une légende et un lien par image. Images prises dans la médiathèque ou envoyées directement (4 Mo par envoi, 20 images par diaporama). Le défilement se met en pause au survol.

- **Offres d'emploi** : postes affichés sur la page Carrières (intitulé, lieu, contrat, description, ordre, publication). Chaque offre publiée est proposée dans le formulaire de candidature ; sans offre, la page propose la candidature spontanée.
- **Logos partenaires** : logos affichés en bas de la page Partenaires (nom, image, lien facultatif vers le site du partenaire, ordre, visibilité). La section reste masquée tant qu'aucun logo n'est visible ; son titre (« Ils nous font confiance ») se modifie dans Textes du site › Partenaires.

- **Programmes & projets** (super administrateur, administrateur web, éditeur, service client) : fiches affichées sur la page publique **Programmes & Projets** (`/programmes`, onglet du menu entre Solutions B2B et Partenaires). La liste montre chaque fiche (photos, vidéos, actions) ; **Modifier** ouvre sa page d'édition, et une création y mène directement. Pour chaque fiche : **type** (programme ou projet, qui détermine la section où elle apparaît), titre, **statut** (à venir, en cours, terminé), lieu ou zone, période (texte libre, ex. « 2025 – 2027 »), résumé, description (mise en forme avec la barre d'outils), image principale, ordre d'affichage et publication, plus :
  - **Galerie de photos** (24 maximum) : ajout de plusieurs photos à la fois, ordre, retrait ;
  - **Vidéos** (8 maximum) : fichier MP4 / WebM de 4 Mo maximum, ou lien YouTube / Vimeo, avec un titre ;
  - **Actions menées** : date en texte libre (« Mars 2026 »), titre et description, affichées en frise.

  La page de détail présente l'image principale à gauche et le texte à droite (l'un sous l'autre sur téléphone), puis les actions, la galerie (photo agrandie au clic) et les vidéos. Une photo ou une vidéo utilisée par une fiche ne peut pas être supprimée des Médias.
  Sur la page publique, chaque carte affiche le résumé (ou le début de la description) sur 3 lignes et un lien **« Voir plus »** vers sa page de détail (`/programmes/<identifiant>`) avec la description complète. Les cartes sont **classées par statut** (en cours, puis à venir, puis terminés ; l'ordre d'affichage départage) et le visiteur peut **filtrer** avec les boutons **Tous · En cours · À venir · Terminés** (lien partageable, ex. `/programmes?statut=termine`) : gardez le statut de chaque fiche à jour (un programme achevé doit passer en « Terminé »). Une fiche décochée « Publié » reste dans le back-office mais disparaît du site. Les textes de la page (en-tête, titres des sections, libellés des statuts) se modifient dans **Textes du site › Programmes & Projets**, et deux diaporamas peuvent y être placés (**Diaporamas** : en-tête, et sous les programmes et projets). Les développeurs disposent des mêmes opérations en JSON sur `/api/admin/programmes` (liste, création) et `/api/admin/programmes/:id` (détail, modification, suppression), avec les mêmes droits que le back-office.

- **Textes du site** (super administrateur, administrateur web) : titres et textes de l'**accueil** (bandeau principal, arguments, rubriques, appel final), du **pied de page** (présentation sous le logo, newsletter), de **Qui sommes-nous** (chiffres clés, histoire, vision, mission, valeurs, gouvernance, engagements), de **Contact** (en-tête, libellés, sujets du formulaire, carte), des **Activités**, des **Solutions B2B** (publics, étapes, choix du formulaire de devis), de **Programmes & Projets** (en-tête, titres des sections, libellés des statuts, message sans publication), de **Carrières**, d'**Investir** et de **Partenaires** (types de partenariat, critères, choix du formulaire), de la **FAQ** et de **Média** (titres, encadrés), de la **page introuvable** (404), ainsi que l'**en-tête et le pied de page** (bouton Espace pro, colonnes de liens au format « Libellé | /adresse », liens légaux). Chaque page publique a aussi sa **description pour Google** (onglet de la page, section Référencement). Un champ vide reprend le texte d'origine ; « Rétablir les textes d'origine » annule toutes les modifications d'une page. Visible sur le site d'ici une minute.

## 9. Paramètres

- **Identité et coordonnées** (super administrateur) : téléphone, WhatsApp, e-mail, adresse, horaires, réseaux sociaux, message du bandeau.
- **Livraison et paiement**, un onglet par pays (Togo, Bénin, Ghana, et la liste **« Autre pays »** pour les 51 autres) : zones, frais, délais, seuil de livraison offerte (dans la monnaie du pays ; 0 = jamais), moyens de paiement. Le Bénin et le Ghana démarrent avec le seul retrait au dépôt : ajoutez leurs zones avant d'y vendre. Un autre pays, tant que rien n'est enregistré pour lui, propose « Expédition depuis le Togo » (frais et délai confirmés par l'équipe) et « Paiement après confirmation » ; ses frais et son seuil se saisissent dans sa monnaie.
- **Devises** : un taux par monnaie (« Pour 1 000 FCFA »), avec la monnaie, ses pays et un exemple (« 10 000 FCFA donnent … »). Les prix des produits (format, prix barré, prix pro, paliers de gros) sont convertis à ces taux dans les pays d'une autre monnaie que le FCFA, puis arrondis à 3 chiffres. Les taux sont **automatiques** : **mis à jour chaque nuit** (service public de taux de change), sans intervention ; **« Mettre à jour maintenant »** le fait sur-le-champ. Cochez **« Fixé »** pour garder un taux saisi à la main. Le **Ghana** est converti comme les autres pays, sauf pour les prix en cedis saisis dans une fiche, qui passent devant ; le **Bénin** et les pays du **franc CFA** (UEMOA, CEMAC, à parité) ne sont pas convertis. Les types de prix (crédit…) sont convertis eux aussi.
- **Moyens de paiement** : activer ou désactiver le paiement à la livraison, Mobile Money, carte. Au **Ghana**, seul le paiement à la livraison est proposé (FedaPay ne traite que le FCFA). Tant que la clé FedaPay n'est pas configurée, Mobile Money et carte sont masqués à la commande même s'ils sont actifs : seul le paiement à la livraison est proposé.
- **Intégrations** : état des branchements (paiement, e-mails, SMS, ERP AfriGes, CRM AfriFlow). Ils se règlent sur l'hébergeur par l'équipe technique (docs/deploiement.md).

## 10. Rapports

Ventes, panier moyen, meilleures ventes, **paniers abandonnés** (clients à relancer), leads par type et par étape, **temps de première réponse**, recherches les plus fréquentes et **recherches sans résultat** (produits demandés absents du catalogue). Trafic et sources : dans l'outil d'analytics (Google Analytics via Tag Manager).

### Liaisons AfriGes et CRM

**Liaisons AfriGes & CRM** (menu, sous Rapports) suit en un seul écran ce que deviennent les commandes et les demandes du site, sur 7, 30 ou 90 jours :

- **Sur le site** : commandes du Togo confirmées, dont transmises à AfriGes et en attente ; demandes reçues, dont envoyées au CRM ; **formats reliés à AfriGes** (ex. « 12 / 39 ») ; produits reliés en rupture ; date de la dernière mise à jour du catalogue par AfriGes. Chaque carte mène à la liste concernée.
- **Dans AfriGes** : commandes en ligne par statut et montant (à valider, validées, en préparation, expédiées, livrées, rejetées, annulées), délai moyen de validation, articles sans Réf. AfriGes à associer, et la liste des commandes **en attente de validation** avec leur temps d'attente.
- **Dans le CRM** : nouveaux contacts venus du site, opportunités par étape (nouvelle, qualification, proposition, négociation, gagnée, perdue) et montant, part des opportunités traitées, et celles **pas encore traitées**.

Si AfriGes ou le CRM ne répond pas, son bloc l'indique et le reste de l'écran s'affiche. À surveiller chaque semaine : les formats sans Réf. AfriGes, les commandes qui attendent leur validation, et les opportunités non traitées.

## 11. Bonnes pratiques de sécurité

- Ne partagez jamais votre mot de passe ni vos codes de secours ; un compte par personne.
- Déconnectez-vous sur un ordinateur partagé.
- Un départ dans l'équipe : le super administrateur **bloque** le compte ou lui retire son rôle (Clients & équipe), ce qui ferme ses sessions.
- Consultez le Journal en cas de doute sur une modification.

### Alertes de sécurité

L'équipe reçoit un e-mail « [Sécurité] … » (adresse `STAFF_NOTIFY_EMAIL`, à défaut tous les super administrateurs) quand :

- un rôle est modifié, un compte de l'équipe est créé ou un compte est bloqué ;
- un super administrateur réinitialise le mot de passe ou la double authentification d'un compte ;
- 5 mots de passe erronés sont saisis en 15 minutes sur un compte de l'équipe ;
- 3 codes de double authentification sont refusés en 15 minutes sur un compte de l'équipe (le mot de passe a donc été trouvé : changez-le).

Si l'action n'est pas attendue : bloquez le compte dans Clients & équipe, puis vérifiez le Journal (actions `connexion-echouee`, `double-auth-echouee`).

### Changer son mot de passe et gérer sa double authentification

Lien **« Mot de passe & 2FA »** en haut du back-office (page « Sécurité du compte ») :

- **Changer de mot de passe** : mot de passe actuel puis nouveau (10 caractères minimum). Vos autres appareils sont déconnectés.
- **Nouveaux codes de secours** : si vous avez utilisé ou égaré les vôtres. Les anciens ne fonctionnent plus ; notez les nouveaux, ils ne sont affichés qu'une fois.
- **Changer d'application ou de téléphone** : une nouvelle clé est créée (nouveau QR code et nouveaux codes de secours), l'ancienne application ne fonctionne plus. Terminez l'activation sur la même page : tant que le nouveau code n'est pas confirmé, le back-office reste inaccessible.

Mot de passe oublié : lien « Mot de passe oublié » sur la page de connexion (e-mail de réinitialisation), ou demandez à un super administrateur.

### Réinitialiser le mot de passe ou la double authentification d'un compte (super administrateur)

Dans **Clients & équipe**, sur la ligne du compte (le vôtre exclu) :

- **Réinitialiser le mot de passe** : un mot de passe provisoire s'affiche **une seule fois**. Transmettez-le de vive voix, jamais par e-mail. Les sessions du compte sont fermées ; la personne se connecte avec ce mot de passe puis le change.
- **Réinitialiser la 2FA** (téléphone perdu **et** codes de secours perdus) : la clé est supprimée, les appareils de confiance oubliés et les sessions fermées. Un membre de l'équipe réactive la double authentification avec une nouvelle clé à sa connexion suivante.

**Vérifiez l'identité de la personne avant toute réinitialisation** (appel, rencontre). Les deux actions sont inscrites au Journal et déclenchent une alerte de sécurité.

Si aucun super administrateur ne peut se connecter, une personne ayant accès à la base lance :

```
npm run admin:reset-2fa -- email@exemple.com
```

(`admin:reset-2fa:prod` pour la production.) La commande demande confirmation et a les mêmes effets que le bouton « Réinitialiser la 2FA ».
