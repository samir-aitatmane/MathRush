import { table, integer, text, boolean, index } from 'sdk/db';

// Un joueur = un utilisateur Telegram. On garde son meilleur score.
export const players = table('players', {
  id:          integer('id').primaryKey({ autoIncrement: true }),
  tgId:        integer('tg_id').unique().notNull(),
  name:        text('name').notNull(),
  bestScore:   integer('best_score').notNull().default(0),
  bestCorrect: integer('best_correct').notNull().default(0),
  gamesPlayed: integer('games_played').notNull().default(0),
  updatedAt:   integer('updated_at').notNull().default(0), // unix ms
}, (t) => ({
  bestIdx: index('idx_players_best').on(t.bestScore),
}));

// Une partie. Créée au début (startGame), clôturée à la fin (submitScore).
// Sert à vérifier que la partie a vraiment duré ~60 s (anti-triche simple).
export const games = table('games', {
  id:        integer('id').primaryKey({ autoIncrement: true }),
  tgId:      integer('tg_id').notNull(),
  startedAt: integer('started_at').notNull(), // unix ms
  finished:  boolean('finished').notNull().default(false),
  score:     integer('score').notNull().default(0),
  correct:   integer('correct').notNull().default(0),
}, (t) => ({
  userIdx: index('idx_games_user').on(t.tgId),
}));
