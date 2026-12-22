import type { Artist, GameState, NpcOwner, WeeklyHeadline } from '../types';
import { getCityById } from './dataLoader';

export function isArtistUnlocked(artist: Artist): boolean {
  return artist.isUnlocked !== false;
}

export function isArtistVisibleToPlayer(artist: Artist): boolean {
  if (isArtistUnlocked(artist)) return true;
  return artist.unlock?.visibility !== 'hidden_until_unlock';
}

export function checkArtistUnlockRequirements(
  artist: Artist,
  state: Pick<GameState, 'week' | 'escalafon' | 'reputacion' | 'owners'>,
): { ok: boolean; reason?: string; unmet: string[] } {
  const cond = artist.unlock;
  if (!cond) {
    return { ok: true, unmet: [] };
  }

  const unmet: string[] = [];

  if (typeof cond.minWeek === 'number' && state.week < cond.minWeek) {
    unmet.push(`Sem. ${cond.minWeek}`);
  }
  if (typeof cond.minEscalafon === 'number' && state.escalafon < cond.minEscalafon) {
    unmet.push(`Esc. ${cond.minEscalafon}`);
  }
  if (typeof cond.minReputation === 'number' && state.reputacion < cond.minReputation) {
    unmet.push(`Rep. ${cond.minReputation}`);
  }
  if (cond.minOwnerTrust) {
    const owner = state.owners.find((o) => o.id === cond.minOwnerTrust!.ownerId);
    const trust = owner?.playerTrust ?? 0;
    if (trust < cond.minOwnerTrust.trust) {
      unmet.push(`${owner?.name ?? cond.minOwnerTrust.ownerId} (${cond.minOwnerTrust.trust} conf.)`);
    }
  }

  if (unmet.length > 0) {
    return { ok: false, reason: `Requiere ${unmet.join(' + ')}`, unmet };
  }
  return { ok: true, unmet: [] };
}

export function formatArtistUnlockHint(artist: Artist, owners: NpcOwner[]): string {
  const cond = artist.unlock;
  if (!cond) return '';
  const parts: string[] = [];
  if (typeof cond.minWeek === 'number') parts.push(`Sem. ${cond.minWeek}`);
  if (typeof cond.minEscalafon === 'number') parts.push(`Esc. ${cond.minEscalafon}`);
  if (typeof cond.minReputation === 'number') parts.push(`Rep. ${cond.minReputation}`);
  if (cond.minOwnerTrust) {
    const owner = owners.find((o) => o.id === cond.minOwnerTrust!.ownerId);
    parts.push(`${owner?.name ?? 'Contacto'} ≥${cond.minOwnerTrust.trust} conf.`);
  }
  return parts.join(' · ');
}

/**
 * Evaluates locked artists against current week/progression/trust.
 * Newly unlocked artists flip `isUnlocked = true`, record `unlockedAtWeek`,
 * and emit a headline announcing either the new band formation or circuit availability.
 */
export function processArtistUnlocks(state: GameState, headlines: WeeklyHeadline[]): number {
  let unlockedCount = 0;

  for (const artist of state.artists) {
    if (isArtistUnlocked(artist)) continue;
    const req = checkArtistUnlockRequirements(artist, state);
    if (!req.ok) continue;

    artist.isUnlocked = true;
    artist.unlockedAtWeek = state.week;
    unlockedCount += 1;

    const cityName = getCityById(artist.homeCityId)?.nombre ?? artist.homeCityId;
    const isNewFormation = artist.unlock?.visibility === 'hidden_until_unlock';
    const text =
      artist.unlock?.formationHeadline ??
      (isNewFormation
        ? `¡Se formó una nueva banda en ${cityName}! Debuta ${artist.name} (${artist.primaryGenre}) y ya suena en el circuito.`
        : `${artist.name} se destrabó en ${cityName} y ya está disponible para fechas y roster.`);

    headlines.push({
      id: `hl_artist_unlock_${artist.id}_${state.week}`,
      week: state.week,
      cityId: artist.homeCityId,
      severity: 'oportunidad',
      text,
    });
  }

  return unlockedCount;
}
