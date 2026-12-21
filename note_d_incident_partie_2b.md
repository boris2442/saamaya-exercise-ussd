# Note d'incident — Partie 2B

## 1. Faits constatés
* **Risque de double débit sur la session `S-101` (5 000 FCFA, marchand `4839`) :**
  * `10:02:11` : saisie du PIN (`4821`) en clair dans les journaux (`session=S-101 ecran PIN saisie=PIN`) — anomalie de sécurité majeure.
  * `10:02:12` : premier envoi de paiement (`ref=R-771`, `montant=5000`, `marchand=4839`).
  * `10:02:27` : dépassement de délai après 15 secondes (`paiement delai_depasse ref=R-771`).
  * `10:02:28`–`10:02:29` : second envoi avec une nouvelle référence (`ref=R-772`) qui réussit immédiatement (`paiement=succes ref=R-772`).
  * `10:02:41` : arrivée tardive d'une notification confirmant que `R-771` a également réussi (`notification ref=R-771 statut=succes`).
* **Panne du produit `boutique` (3 échecs consécutifs) :**
  * `10:05:40` (`S-102`), `10:05:43` (`S-103`) et `10:05:49` (`S-104`) retournent `produit boutique erreur connexion_refusee`.
* **Service `paiement` toujours fonctionnel :**
  * `10:06:10` (`S-105`) retourne `produit=paiement reponse=200`.

## 2. Cause
* **Ce qui est certain :**
  * Après l'expiration du délai sur `R-771`, une seconde requête a été émise avec une **nouvelle référence** (`R-772`) au lieu de traiter la transaction initiale comme étant en attente de confirmation.
  * Le service `boutique` est injoignable (`connexion_refusee`), alors que la passerelle USSD et le produit `paiement` répondent normalement (`200`).
  * Le code PIN (`4821`) a été journalisé en clair à `10:02:11`.
* **Ce qui reste à vérifier :**
  * Si le compte du client (`S-101`) a réellement subi deux débits effectifs côté prestataire/base de données.
  * La cause technique exacte du `connexion_refusee` sur `boutique` (processus arrêté, port fermé, mauvaise URL ou maintenance non signalée).
  * Si d'autres sessions ont aussi exposé des codes PIN dans les journaux.

## 3. Ce que je fais dans les 15 premières minutes
* **Isoler `boutique` sans couper `paiement` :** désactiver `boutique` (`is_active = false`) dans la table de routage pour la retirer du menu USSD à chaud et vérifier `GET /sante`.
* **Vérifier `S-101` en lecture seule :** contrôler l'état réel de `R-771` et `R-772` en base de données et vérifier si un double débit existe.
* **Sécuriser et alerter :** prévenir immédiatement le responsable technique de permanence de la panne `boutique`, du doublon potentiel `S-101` et de l'exposition du PIN dans les journaux.



## 4. Ce que je ne fais pas sans autorisation

* Je ne supprime ni ne modifie aucune transaction (`R-771` ou `R-772`) avant d'avoir établi leur état réel.
* Je ne déclenche aucun remboursement manuel sans validation du responsable habilité.
* Je ne redémarre pas les services et ne modifie pas leur configuration sans accord du responsable technique.
* Je ne supprime pas les journaux : ils constituent des preuves nécessaires à l'analyse de l'incident.

**Personnes à contacter :**
* Le responsable technique pour la panne de `boutique`, la sécurisation des journaux et la correction du mécanisme de paiement.
* Le responsable des opérations ou des paiements pour confirmer le risque de double débit et autoriser toute éventuelle régularisation financière.






## 5. Correction durable et test qui prouve qu'elle fonctionne
* **Correction durable :**
  * **Idempotence des paiements et gestion des timeouts :** conserver la même référence/clé d'idempotence pour une confirmation donnée ; en cas de dépassement de délai, passer la transaction en statut `PENDING` sans jamais relancer un nouvel envoi sous une nouvelle référence, et rendre le traitement des notifications asynchrones idempotent.
  * **Sécurité des journaux :** ne jamais logger la saisie brute à l'étape `PIN` (masquage systématique ou omission).
  * **Supervision produit :** maintenir la table de routage dynamique, la trace d'audit des changements, `GET /sante` et l'alerte automatique après 3 échecs consécutifs.
* **Test qui prouve qu'elle fonctionne :**
  * **Test de non-doublon / timeout (règles 5 et 6) :** simuler une confirmation envoyée deux fois ainsi qu'un délai dépassé de 15 s suivi d'une notification tardive ; vérifier qu'un seul paiement est créé en base, qu'il passe de `PENDING` à `SUCCESS` et qu'aucun message final immédiat n'est affiché avant confirmation.
  * **Test de sécurité du PIN (règle 7) :** vérifier automatiquement qu'aucun log ni champ en base ne contient le PIN en clair.
  * **Test de panne produit :** provoquer 3 échecs consécutifs sur `boutique` pour vérifier le déclenchement de l'alerte, puis désactiver `boutique` et confirmer qu'elle disparaît du menu pendant que `paiement` reste disponible.
