// POST /api/startGame — appelé quand le joueur lance une partie.
import { db } from 'sdk';
import { games } from '../schema.js';
import { requireUser, upsertPlayer } from '../lib/game.js';

export default async function (input, ctx) {
  const user = requireUser(ctx);
  await upsertPlayer(user);

  const rows = await db.insert(games)
    .values({ tgId: user.id, startedAt: Date.now() })
    .returning({ id: games.id });

  return { gameId: rows[0].id };
}
