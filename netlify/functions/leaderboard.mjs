// Global top 10 leaderboard. Netlify Function (v2) + Netlify Blobs, no database needed.
// GET  /.netlify/functions/leaderboard  -> [{n, s, z, t}] (top 10)
// POST /.netlify/functions/leaderboard  -> {name, score, flight, closes, zone}, returns the new top 10
import { getStore } from '@netlify/blobs';

const TOP = 10, MAX_SCORE = 100000, COOLDOWN_MS = 8000;
const ZONES = ['Lower sky', 'Orbit', 'Moon run', 'Mars pass', 'Deep space', 'Nebula', 'Event horizon'];
const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: {'Content-Type': 'application/json', 'Cache-Control': 'no-store'},
});

async function handler(req, context) {
  const store = getStore('meteorite-rise');
  const read = async () => (await store.get('top10', {type: 'json'})) || [];

  if (req.method === 'GET') return json(await read());
  if (req.method !== 'POST') return json({error: 'Method not allowed'}, 405);

  let b;
  try { b = await req.json(); } catch { return json({error: 'Bad JSON'}, 400); }

  // clean the name: no control characters, collapsed spaces, max 16 characters
  const name = String(b.name ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').split(/\s+/).filter(Boolean).join(' ').slice(0, 16);
  const score = Math.floor(Number(b.score)), flight = Number(b.flight);
  if (!name || name === 'Pilot') return json({error: 'Choose a name first'}, 400);
  if (!Number.isFinite(score) || score < 1 || score > MAX_SCORE) return json({error: 'Bad score'}, 400);
  // plausibility: the game cannot award more than about 60 points per second of flight
  if (!Number.isFinite(flight) || flight < 3 || score > flight * 60 + 50) return json({error: 'Score not plausible'}, 422);
  const zone = ZONES.includes(b.zone) ? b.zone : ZONES[0];

  // one submission every few seconds per visitor
  const ip = String(context?.ip || 'unknown').replace(/[^a-zA-Z0-9.:]/g, '_');
  const rlKey = `rl-${ip}`, now = Date.now();
  const last = Number(await store.get(rlKey)) || 0;
  if (now - last < COOLDOWN_MS) return json({error: 'Slow down'}, 429);
  await store.set(rlKey, String(now));

  const rows = await read();
  const mine = rows.find(r => r.n.toLowerCase() === name.toLowerCase());
  if (mine) { if (score > mine.s) Object.assign(mine, {n: name, s: score, z: zone, t: now}); }
  else rows.push({n: name, s: score, z: zone, t: now});
  rows.sort((a, c) => c.s - a.s || a.t - c.t);
  rows.length = Math.min(rows.length, TOP);
  await store.setJSON('top10', rows);
  return json(rows);
}

export default async (req, context) => {
  try { return await handler(req, context); }
  catch (err) { console.error('leaderboard error', err); return json({error: 'Leaderboard storage error'}, 500); }
};