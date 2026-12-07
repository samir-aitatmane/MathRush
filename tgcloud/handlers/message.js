// handlers/message.js — reçoit chaque message envoyé au bot.
import { api } from 'sdk';
import { MINI_APP_URL } from '../lib/config.js';
import { topPlayers } from '../lib/game.js';

const MEDALS = ['🥇', '🥈', '🥉'];

function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function playButton(chatType) {
  if (!MINI_APP_URL) return undefined;
  // Les boutons web_app ne marchent qu'en conversation privée.
  if (chatType !== 'private') return undefined;
  return { inline_keyboard: [[{ text: '🧮 Jouer', web_app: { url: MINI_APP_URL } }]] };
}

export default async function (message, ctx) {
  const text = (message.text || '').trim();
  const chatId = message.chat.id;
  const command = text.startsWith('/') ? text.split(/[\s@]/)[0].toLowerCase() : null;

  if (command === '/top' || command === '/classement') {
    const top = await topPlayers(10);
    const lines = top.length
      ? top.map((p, i) => `${MEDALS[i] || `${i + 1}.`} ${escapeHtml(p.name)} — <b>${p.bestScore}</b> pts`)
      : ['Personne n’a encore joué. Sois le premier !'];
    await api.sendMessage({
      chat_id: chatId,
      parse_mode: 'HTML',
      text: `🏆 <b>Classement Calcul Express</b>\n\n${lines.join('\n')}`,
      reply_markup: playButton(message.chat.type),
    });
    return;
  }

  // /start et tout autre message en privé : présentation + bouton Jouer.
  if (message.chat.type !== 'private' && command !== '/start') return;

  const firstName = escapeHtml((message.from && message.from.first_name) || '');
  await api.sendMessage({
    chat_id: chatId,
    parse_mode: 'HTML',
    text:
      `🧮 <b>Calcul Express</b>\n\n` +
      `Salut ${firstName} ! Tu as <b>60 secondes</b> pour résoudre un maximum de calculs.\n` +
      `Plus tu enchaînes, plus ça devient dur… et plus tu marques de points.\n\n` +
      `/top — voir le classement` +
      (MINI_APP_URL ? '' : '\n\n⚠️ Le jeu n’est pas encore configuré (MINI_APP_URL vide).'),
    reply_markup: playButton(message.chat.type),
  });
}
