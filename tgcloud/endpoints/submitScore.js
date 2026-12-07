// POST /api/submitScore — appelé à la fin des 60 secondes.
// input: { gameId, score, correct }
import { db, EndpointError } from 'sdk';
import { eq } from 'sdk/db';
import { games, players } from '../schema.js';
import {
  GAME_SECONDS, MAX_POINTS_PER_ANSWER, MAX_CORRECT,
  requireUser, upsertPlayer, rankOf, totalPlayers,
} from '../lib/game.js';

function toInt(v) {
  const n = Number(v);
  return Number.isInteger(n) && n >= 0 ? n : -1;
}

export default async function (input, ctx) {
  const user = requireUser(ctx);
  const gameId = toInt(input.gameId);
  const score = toInt(input.score);
  const correct = toInt(input.correct);
  if (gameId < 0 || score < 0 || correct < 0) {
    throw new EndpointError('Données invalides', { code: 'BAD_INPUT' });
  }

  const game = await db.select().from(games).where(eq(games.id, gameId)).get();
  if (!game || game.tgId !== user.id) {
    throw new EndpointError('Partie introuvable', { code: 'NOT_FOUND' });
  }
  if (game.finished) {
    throw new EndpointError('Partie déjà terminée', { code: 'ALREADY_FINISHED' });
  }

  // Anti-triche simple : durée réelle et score plausibles.
  const elapsed = Date.now() - game.startedAt;
  const tooFast = elapsed < (GAME_SECONDS - 3) * 1000;
  const tooOld = elapsed > 30 * 60 * 1000;
  const impossible = correct > MAX_CORRECT || score > correct * MAX_POINTS_PER_ANSWER;
  if (tooFast || tooOld || impossible) {
    await db.update(games).set({ finished: true }).where(eq(games.id, gameId)).run();
    throw new EndpointError('Score refusé', { code: 'REJECTED' });
  }

  await db.update(games)
    .set({ finished: true, score, correct })
    .where(eq(games.id, gameId))
    .run();

  const player = await upsertPlayer(user);
  const newRecord = score > player.bestScore;
  await db.update(players)
    .set({
      gamesPlayed: player.gamesPlayed + 1,
      updatedAt: Date.now(),
      ...(newRecord ? { bestScore: score, bestCorrect: correct } : {}),
    })
    .where(eq(players.tgId, user.id))
    .run();

  const best = newRecord ? score : player.bestScore;
  return {
    newRecord,
    best,
    rank: await rankOf(best),
    total: await totalPlayers(),
  };
}
