import { db, EndpointError } from 'sdk';
import { eq, gt, asc, desc, sql } from 'sdk/db';
import { players } from '../schema.js';

// Règles partagées entre les endpoints.
export const GAME_SECONDS = 60;
export const MAX_POINTS_PER_ANSWER = 80; // 10 × niveau 6 + bonus combo max 20
export const MAX_CORRECT = 150;          // plus de 2 bonnes réponses / s = suspect

export function displayName(user) {
  const full = [user.first_name, user.last_name].filter(Boolean).join(' ').trim();
  return (full || user.username || 'Joueur').slice(0, 40);
}

export function requireUser(ctx) {
  const user = ctx.initData && ctx.initData.user;
  if (!user || !user.id) {
    throw new EndpointError('Ouvre le jeu depuis Telegram', { code: 'NO_USER' });
  }
  return user;
}

// Crée le joueur s'il n'existe pas, met son nom à jour sinon.
export async function upsertPlayer(user) {
  const name = displayName(user);
  await db.insert(players)
    .values({ tgId: user.id, name, updatedAt: Date.now() })
    .onConflictDoUpdate({ target: players.tgId, set: { name } })
    .run();
  return db.select().from(players).where(eq(players.tgId, user.id)).get();
}

// Rang = 1 + nombre de joueurs avec un meilleur score strictement supérieur.
export async function rankOf(bestScore) {
  if (!bestScore) return null;
  const n = await db.$count(players, gt(players.bestScore, bestScore));
  return n + 1;
}

export async function topPlayers(limit = 10) {
  return db.select({
    tgId: players.tgId,
    name: players.name,
    bestScore: players.bestScore,
    bestCorrect: players.bestCorrect,
  })
    .from(players)
    .where(gt(players.bestScore, 0))
    .orderBy(desc(players.bestScore), asc(players.updatedAt))
    .limit(limit)
    .all();
}

export async function totalPlayers() {
  const row = await db.get(sql`SELECT count(*) AS c FROM players WHERE best_score > 0`);
  return row ? row.c : 0;
}
