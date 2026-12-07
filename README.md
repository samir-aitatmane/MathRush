# Calcul Express 

Mini App Telegram : 60 secondes pour résoudre un maximum de calculs.
Hébergée entièrement sur **Telegram Serverless** (pas de serveur à louer).

## Contenu

| Fichier | Rôle |
|---|---|
| `web/` | Le jeu (HTML/CSS/JS), hébergé tel quel comme Mini App |
| `tgcloud/schema.js` | Base de données : tables `players` et `games` |
| `tgcloud/endpoints/startGame.js` | Enregistre le début d'une partie |
| `tgcloud/endpoints/submitScore.js` | Valide et enregistre le score (anti-triche simple) |
| `tgcloud/endpoints/leaderboard.js` | Top 10 + record et rang du joueur |
| `tgcloud/handlers/message.js` | Le bot : `/start` (bouton Jouer) et `/top` (classement) |
| `tgcloud/lib/config.js` | L'adresse de la Mini App (à remplir) |

## Mise en ligne

1. Dans **@BotFather** : `/newbot`, puis dans le bot → *Bot Settings* → **Serverless** → activer.
   Ouvre ensuite **CLI Access** pour copier le token d'accès (≠ token du bot).
2. Dans ce dossier :
   ```bash
   npm install
   npx tgcloud login
   npx tgcloud push
   npx tgcloud migrate
   ```
   `push` affiche l'adresse de la Mini App (`https://app<id>.tgcloud.ai/`).
3. Colle cette adresse dans `tgcloud/lib/config.js` (`MINI_APP_URL`), puis :
   ```bash
   npx tgcloud push
   ```
4. (Conseillé) Dans @BotFather → *Bot Settings* → *Configure Mini App* : mets la même adresse,
   pour avoir le bouton « Ouvrir » sur le profil du bot.
5. Écris `/start` à ton bot → **Jouer**.

## Tester

- **Le jeu seul** : ouvre `web/index.html` dans un navigateur. Hors de Telegram, les scores
  sont gardés en local (mode test).
- **Un endpoint dans le cloud** :
  ```bash
  npx tgcloud run endpoints/leaderboard '{}' --ctx '{ initData: { user: { id: 1, first_name: "Test" } } }'
  ```

## Règles du jeu

- Niveau 1 → 6 : il monte toutes les 5 bonnes réponses (+, −, puis ×, puis ÷, nombres plus grands).
- Points par bonne réponse : `10 × niveau + 2 × combo` (combo plafonné à 10).
- Erreur : le combo retombe à 0. « Passer » : −2 secondes.
- Le serveur refuse un score si la partie a duré moins de ~57 s ou si le score est impossible.
