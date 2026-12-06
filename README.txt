# Pinceau Finder — version Supabase

## Fichiers
- `index.html` : recherche, consultation, suppression et accès à l'ajout.
- `ajouter.html` : ajout et modification.
- `config.js` : URL Supabase et clé publique (anon/publishable).
- `common.js` : fonctions partagées (connexion et accès Supabase).
- `schema.sql` : création de la table et règles de sécurité.

## Mise en service
1. Crée un projet sur https://supabase.com/.
2. Dans Supabase > SQL Editor, exécute tout le contenu de `schema.sql`.
3. Dans Authentication > Users, crée ton utilisateur (adresse e-mail et mot de passe).
   Pour un usage privé, désactive les inscriptions publiques dans Authentication > Settings.
4. Dans Project Settings > API, copie le Project URL et la clé `anon` / `publishable`.
5. Ouvre `config.js` et remplace les deux valeurs d'exemple par celles de ton projet.
   N'utilise JAMAIS la clé `service_role` dans les fichiers du site.
6. Place les cinq fichiers dans le même dossier de ton dépôt GitHub et publie avec GitHub Pages.
7. Ouvre `index.html`, connecte-toi, puis ajoute les pinceaux.

## Sécurité
- La connexion e-mail/mot de passe est requise.
- La table utilise Row Level Security (RLS).
- Chaque compte ne peut lire/modifier/supprimer que ses propres fiches.
- La clé publique est prévue pour le navigateur ; les règles RLS protègent les données.
- Ne publie jamais de clé `service_role`.

## Caméra
La caméra fonctionne uniquement en contexte sécurisé (HTTPS ou localhost), avec autorisation navigateur.
Le lecteur automatique `BarcodeDetector` dépend de la prise en charge du navigateur. Si indisponible, la saisie manuelle reste possible.

## Export Excel
La base de données est désormais Supabase, et non un classeur Excel dans le dossier du site.
Tu peux exporter les données depuis Supabase (Table Editor > pinceaux > Export) en CSV, puis ouvrir le CSV dans Excel.
