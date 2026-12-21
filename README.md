# saamaya-exercise-ussd


Service de paiement USSD — Exercice pratique Saamaya
Service USSD simulé permettant à un client de payer un marchand via `*000#`, avec gestion fiable des paiements (coupure, idempotence, délai dépassé), sécurisation du code PIN, routage dynamique des produits, supervision via `GET /sante` et note d'incident.
> **Livrables inclus dans ce dépôt :**
> - Code source Node.js / TypeScript / PostgreSQL (Prisma)
> - Tests automatiques pour les règles **4, 5, 6 et 7**
> - Note d'incident de la Partie 2B : [`INCIDENT_NOTE.md`](./INCIDENT_NOTE.md)
---
1. Stack et architecture
Runtime & Langage : Node.js, TypeScript (`moduleResolution: nodenext`)
Base de données & ORM : PostgreSQL, Prisma ORM
Tests & Outillage : `node:test` + `tsx` pour l'exécution directe des tests TypeScript
Organisation des principaux modules
```text

### Documents de conception

Le dossier `public/` contient également les documents de conception du système :

- **Cahier de conception technique** : présentation de l'architecture et des choix techniques.
- **Diagramme de cas d'utilisation (Use Case)** : représentation des acteurs et des fonctionnalités du système.
- **Diagramme de classes** : représentation de la structure des principales entités et de leurs relations.
- **Diagramme de séquence**, si présent : représentation des interactions entre les composants au cours du parcours USSD.



prisma/
  schema.prisma                  # Modèle de données (sessions, paiements, produits, santé, audit)
  seed.ts                        # Données de démonstration (client, marchand, opérateur, produits)
src/
  config/database.ts             # Instance Prisma partagée
  modules/
    authentification/pin.service.ts  # Vérification sécurisée du PIN (sans stockage ni log en clair)
    payments/payments.service.ts     # Paiement simulé, idempotence et statut PENDING/SUCCESS/FAILED
    products/products.service.ts     # Menu dynamique, audit des changements, suivi santé & alertes
    sessions/sessions.service.ts     # Gestion du cycle de vie et d'expiration des sessions USSD (60 s)
    ussd/ussd.service.ts             # Machine à états complète du parcours USSD (POST /ussd)
tests/
  rules-4-5-6.test.ts            # Tests automatisés : coupure, idempotence, délai dépassé (15 s)
  rule-7-pin-security.test.ts    # Tests automatisés : confidentialité du PIN
INCIDENT_NOTE.md                 # Analyse d'incident (Partie 2B)
```



---
2. Installation rapide (moins de 10 minutes)
Prérequis
Node.js (v18+ recommandé)
PostgreSQL en cours d'exécution
Git
Étapes d'installation
Cloner le dépôt et installer les dépendances
```bash
  git clone https://github.com/boris2442/saamaya-exercise-ussd
cd saamaya-exercise-ussd
   npm install
   ```
Configurer les variables d'environnement
Créer un fichier `.env` à la racine du projet (ne jamais le commiter) :
```env
   DATABASE_URL="postgresql://USER:PASSWORD@localhost:5432/samayaa_ussd?schema=public"
   PORT=3000
   ```
Appliquer le schéma Prisma, générer le client et peupler la base
```bash
   npx prisma generate
   npx prisma migrate deploy
   npx tsx --env-file=.env prisma/seed.ts
   npx prisma studio
   ```
(En développement local si vous n'utilisez pas encore les migrations : `npx prisma db push`.)
Vérifier la compilation TypeScript
```bash
   npx tsc --noEmit
   ```
Démarrer le serveur
```bash
   npm run dev
   ```
(Adaptez selon le script de votre `package.json`, par exemple `npx tsx --env-file=.env src/server.ts`.)
---
3. Lancer les tests automatisés
Pour exécuter la suite de tests couvrant les règles 4, 5, 6 et 7 :
```bash
npx tsx --env-file=.env --test tests/rules-4-5-6.test.ts tests/rule-7-pin-security.test.ts
npx tsx scripts/simulateur.ts
```
> **Note :** Le test de la règle 6 dure au moins **16 secondes** car il vérifie réellement le passage de `PENDING` à `SUCCESS` après le délai simulé de 15 secondes.
---
4. Tester le service pas à pas avec Postman
Toutes les requêtes utilisent le header :
`Content-Type: application/json`
Données de test par défaut (issues du seed) :
`msisdn` : `237600000001`
Code marchand actif : `4839`
Code PIN valide : `1234`
---
Scénario A — Paiement réussi (`1000` FCFA)
Utilisez un `sessionId` unique, par exemple `"S-TEST-1000"`.
Choix de la langue (`1` = Français) — `POST http://localhost:3000/ussd`
```json
   { "sessionId": "S-TEST-1000", "msisdn": "237600000001", "saisie": "" }
   ```
Puis confirmer la langue :
```json
   { "sessionId": "S-TEST-1000", "msisdn": "237600000001", "saisie": "1" }
   ```
Attendu : `action: "CONTINUER"` et affichage du menu dynamique (`1. Paiement marchand`, `2. Boutique`, `3. Transport`).
Sélectionner « Paiement marchand »
```json
   { "sessionId": "S-TEST-1000", "msisdn": "237600000001", "saisie": "1" }
   ```
Attendu : Demande du code marchand (`0. Retour`, `00. Menu`).
Saisir le code marchand
```json
   { "sessionId": "S-TEST-1000", "msisdn": "237600000001", "saisie": "4839" }
   ```
Attendu : Demande du montant (`500-100000 FCFA`).
Saisir le montant (`1000`)
```json
   { "sessionId": "S-TEST-1000", "msisdn": "237600000001", "saisie": "1000" }
   ```
Attendu : Récapitulatif avec nom du marchand, montant et `1. Confirmer / 2. Annuler`.
Confirmer le récapitulatif
```json
   { "sessionId": "S-TEST-1000", "msisdn": "237600000001", "saisie": "1" }
   ```
Attendu : Demande du code PIN à 4 chiffres.
Saisir le PIN (`1234`)
```json
   { "sessionId": "S-TEST-1000", "msisdn": "237600000001", "saisie": "1234" }
   ```
Attendu : `action: "TERMINER"`, message `"Paiement reussi (1000 FCFA). Ref: ..."`.
---
Scénario B — Paiement refusé (`2000` FCFA)
Rejouez le même enchaînement avec un nouveau `sessionId` (`"S-TEST-2000"`) et saisissez `"2000"` à l'étape 4.
Attendu à l'étape 6 : `action: "TERMINER"`, message `"Paiement refuse (solde insuffisant). Ref: ..."`.
---
Scénario C — Délai dépassé / asynchrone (`3000` FCFA)
Rejouez le même enchaînement avec `"S-TEST-3000"` et saisissez `"3000"` à l'étape 4.
Attendu immédiatement à l'étape 6 : `action: "TERMINER"`, message indiquant que le paiement est en cours et sera confirmé par notification (ni « réussi », ni « échoué »).
En base de données : le statut passe de `PENDING` à `SUCCESS` après environ 15 secondes.
---
Scénario D — Navigation (`0`, `00`) et blocage PIN
Retour arrière (`0`) / Menu (`00`) : à l'étape du montant, envoyer `"saisie": "0"` revient au code marchand ; `"saisie": "00"` revient au menu principal.
Blocage PIN : saisir 3 fois un PIN erroné (ex. `"9999"`) termine la session avec `"PIN incorrect 3 fois. Session bloquee."`.
---
Scénario E — Exploitation : `GET /sante` et désactivation de « Boutique »
Vérifier l'état des produits
`GET http://localhost:3000/sante`
Attendu : réponse JSON `status: "OK"` listant `PAYMENT`, `SHOP` et `TRANSPORT` avec leur état (`UP`, `DEGRADED` ou `DISABLED`), le nombre d'échecs consécutifs (`consecutiveFailures`), `lastSuccessAt` et `lastErrorAt`.
Désactiver « Boutique » sans redémarrer le serveur
Via la route de bascule produit (si exposée sur votre serveur) ou en mettant `is_active = false` sur `code = 'SHOP'` en base :
Ouvrez une nouvelle session USSD (`"S-TEST-MENU"`).
Attendu : `Boutique` n'apparaît plus dans le menu, tandis que `Paiement marchand` et `Transport` restent accessibles.
Chaque changement est journalisé dans `product_change_logs` (opérateur, date, ancienne et nouvelle valeur).
Tester l'alerte après 3 échecs consécutifs
Si l'adresse `service_address` d'un produit commence par `down://`, sélectionnez ce produit 3 fois depuis le menu USSD :
Les 3 échecs sont comptabilisés dans `product_health`.
Une ligne `[ALERTE PRODUIT]` apparaît dans les journaux serveur.
`GET /sante` affiche le produit en `healthStatus: "DEGRADED"`.
---
5. Choix techniques clés
Fiabilité des paiements (règles 4, 5, 6) :
Aucun paiement n'est créé avant la confirmation explicite et la validation du PIN.
Les paiements sont rattachés de façon idempotente à la session pour empêcher tout double débit en cas de double confirmation.
Les délais dépassés (`3000` FCFA) utilisent un état `PENDING` mis à jour ultérieurement en `SUCCESS`.
Sécurité (règle 7) :
Le code PIN n'est jamais stocké en clair en base de données et n'est jamais écrit dans les journaux.
Blocage automatique de la session après 3 tentatives infructueuses.
Exploitation (Partie 2A) :
Menu USSD généré dynamiquement depuis la table `products` (`is_active = true`, trié par `display_order`).
Traçabilité complète des activations/désactivations dans `product_change_logs`.
Suivi de santé par produit dans `product_health` avec seuil d'alerte à 3 échecs consécutifs.
Robustesse des sessions (règles 1, 2, 3) :
Expiration automatique après 60 secondes d'inactivité.
Écrans concis respectant la limite de 160 caractères.
Navigation standardisée avec `0` (retour) et `00` (menu).
---
6. Limites connues
Service de paiement simulé : les comportements (`1000`, `2000`, `3000` FCFA) et la notification asynchrone après 15 secondes sont simulés en local sans appel à un opérateur réel.
Produits « Boutique » et « Transport » : ce sont des écrans d'attente dédiés à la démonstration du routage dynamique, de `GET /sante` et des alertes (`down://` pour simuler une panne).
Authentification opérateur : la traçabilité d'audit s'appuie sur un opérateur de démonstration (`admin.demo`).
---
## 7. Déclaration d'aide reçue

Conformément aux consignes de l'exercice, je déclare avoir utilisé **Gemini (outil d'intelligence artificielle)** comme outil d'assistance ponctuelle durant le développement.

Cette assistance a principalement porté sur les points suivants :

- L'automatisation de certaines tâches répétitives au cours du développement ;
- L'intégration du menu dynamique dans `ussd.service.ts`, en s'appuyant sur les fonctions définies dans `products.service.ts` ;
- L'identification et la correction de certaines erreurs de typage strict TypeScript, notamment lors de la vérification avec `npx tsc --noEmit` ;
- L'organisation et l'amélioration rédactionnelle de la documentation, notamment `INCIDENT_NOTE.md` et le présent `README.md`.

**Je reste responsable de l'ensemble du travail réalisé.** Les propositions générées avec l'aide de cet outil ont été examinées, adaptées et vérifiées. Le code a été compilé et testé localement afin de m'assurer de sa cohérence et de ma capacité à expliquer les choix techniques, à diagnostiquer les problèmes et à apporter des modifications de manière autonome lors de la restitution.
