import type { MusicGenre, Season } from '../types';

export function formatARS(amount: number): string {
  const sign = amount < 0 ? '-' : '';
  return `${sign}$${Math.abs(Math.round(amount)).toLocaleString('es-AR')}`;
}

export function formatSignedARS(amount: number): string {
  if (amount === 0) return '$0';
  return `${amount > 0 ? '+' : ''}${formatARS(amount)}`;
}

export function seasonLabel(season: Season): string {
  switch (season) {
    case 'verano':
      return 'Verano';
    case 'otono':
      return 'Otoño';
    case 'invierno':
      return 'Invierno';
    case 'primavera':
      return 'Primavera';
  }
}

export function genreLabel(genre: MusicGenre): string {
  switch (genre) {
    case 'cuarteto':
      return 'Cuarteto';
    case 'cumbia':
      return 'Cumbia';
    case 'cachengue':
      return 'Cachengue';
    case 'rkt':
      return 'RKT';
    case 'guaracha':
      return 'Guaracha';
    case 'folklore':
      return 'Folklore';
    case 'rock_indie':
      return 'Rock / Indie';
  }
}

export function archetypeLabel(archetype: string): string {
  switch (archetype) {
    case 'vieja_guardia':
      return 'Vieja guardia';
    case 'estructura_pesada':
      return 'Estructura pesada';
    case 'operadora_media':
      return 'Operadora media';
    case 'borde_callejero':
      return 'Borde callejero';
    default:
      return archetype;
  }
}

export function venueStatusLabel(status: string): string {
  switch (status) {
    case 'open':
      return 'Abierto';
    case 'struggling':
      return 'En baja';
    case 'contested':
      return 'En disputa';
    case 'closed':
      return 'Clausurado';
    case 'available_lot':
      return 'Lote libre';
    default:
      return status;
  }
}

export function permitLabel(status: string): string {
  switch (status) {
    case 'approved':
      return 'Habilitado';
    case 'conditional':
      return 'Condicional';
    case 'revoked':
      return 'Revocado';
    default:
      return status;
  }
}
