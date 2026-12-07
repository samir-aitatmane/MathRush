// POST /api/leaderboard — top 10 + le score et le rang du joueur.
import { api, db } from 'sdk';
import { eq } from 'sdk/db';
import { players } from '../schema.js';
import { requireUser, rankOf, topPlayers, totalPlayers } from '../lib/game.js';

let botUsername = null;

export default async function (input, ctx) {
  const user = requireUser(ctx);
  const me = await db.select().from(players).where(eq(players.tgId, user.id)).get();

  if (!botUsername) {
    try {
      botUsername = (await api.getMe()).username;
    } catch (e) {
      botUsername = null; // le partage sera simplement désactivé
    }
  }

  const best = me ? me.bestScore : 0;
  return {
    top: await topPlayers(10),
    me: {
      tgId: user.id,
      best,
      gamesPlayed: me ? me.gamesPlayed : 0,
      rank: await rankOf(best),
    },
    total: await totalPlayers(),
    botUsername,
  };
}
