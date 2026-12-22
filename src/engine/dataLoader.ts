import citiesRaw from '../data/cities.json';
import venuesWorldRaw from '../data/venues_npc.json';
import extraGigsRaw from '../data/extra_gigs.json';
import artistsRaw from '../data/artists.json';
import type {
  Artist,
  AvailableLot,
  CityConfig,
  CityId,
  ExtraGig,
  ExtraGigsDataset,
  NpcOwner,
  Venue,
  WorldVenuesDataset,
} from '../types';

const cities = citiesRaw as unknown as CityConfig[];
const worldVenues = venuesWorldRaw as unknown as WorldVenuesDataset;
const extraGigsDataset = extraGigsRaw as unknown as ExtraGigsDataset;
const artists = artistsRaw as unknown as Artist[];

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function getCities(): CityConfig[] {
  return clone(cities);
}

export function getCityById(cityId: CityId): CityConfig | undefined {
  const found = cities.find((city) => city.id === cityId);
  return found ? clone(found) : undefined;
}

export function getInitialWorldVenues(): {
  owners: NpcOwner[];
  venues: Venue[];
  availableLots: AvailableLot[];
} {
  const owners: NpcOwner[] = [];
  const venues: Venue[] = [];
  const availableLots: AvailableLot[] = [];

  for (const cityBlock of worldVenues.cities) {
    owners.push(...cityBlock.owners);
    venues.push(...cityBlock.venues);
    availableLots.push(...cityBlock.availableLots);
  }

  return clone({ owners, venues, availableLots });
}

export function getExtraGigs(): ExtraGig[] {
  return clone(extraGigsDataset.gigs);
}

export function getExtraGigById(gigId: string): ExtraGig | undefined {
  const found = extraGigsDataset.gigs.find((gig) => gig.id === gigId);
  return found ? clone(found) : undefined;
}

export function getInitialArtists(): Artist[] {
  return clone(artists);
}

export function validateStaticData(): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  const cityIds = new Set<string>();
  const ownerIds = new Set<string>();
  const venueIds = new Set<string>();
  const lotIds = new Set<string>();
  const gigIds = new Set<string>();
  const artistIds = new Set<string>();

  for (const city of cities) {
    if (cityIds.has(city.id)) {
      errors.push(`Duplicate city id: ${city.id}`);
    }
    cityIds.add(city.id);
    if (!city.eventos_exclusivos || city.eventos_exclusivos.length === 0) {
      errors.push(`City ${city.id} has no exclusive events.`);
    }
  }

  for (const block of worldVenues.cities) {
    if (!cityIds.has(block.cityId)) {
      errors.push(`venues_npc.json references unknown cityId: ${block.cityId}`);
    }
    for (const owner of block.owners) {
      if (ownerIds.has(owner.id)) errors.push(`Duplicate owner id: ${owner.id}`);
      if (owner.cityId !== block.cityId) {
        errors.push(`Owner ${owner.id} cityId (${owner.cityId}) mismatches block (${block.cityId})`);
      }
      if (owner.rivalHostility < 0 || owner.rivalHostility > 100) {
        errors.push(`Owner ${owner.id} rivalHostility out of range: ${owner.rivalHostility}`);
      }
      ownerIds.add(owner.id);
    }
    for (const venue of block.venues) {
      if (venueIds.has(venue.id)) errors.push(`Duplicate venue id: ${venue.id}`);
      if (venue.cityId !== block.cityId) {
        errors.push(`Venue ${venue.id} cityId (${venue.cityId}) mismatches block (${block.cityId})`);
      }
      if (!ownerIds.has(venue.ownerId)) {
        errors.push(`Venue ${venue.id} references unknown ownerId: ${venue.ownerId}`);
      }
      venueIds.add(venue.id);
    }
    for (const lot of block.availableLots) {
      if (lotIds.has(lot.id)) errors.push(`Duplicate lot id: ${lot.id}`);
      if (lot.cityId !== block.cityId) {
        errors.push(`Lot ${lot.id} cityId (${lot.cityId}) mismatches block (${block.cityId})`);
      }
      if (lot.neighborFriction < 0 || lot.neighborFriction > 1) {
        errors.push(`Lot ${lot.id} neighborFriction out of [0,1]: ${lot.neighborFriction}`);
      }
      lotIds.add(lot.id);
    }
  }

  for (const gig of extraGigsDataset.gigs) {
    if (gigIds.has(gig.id)) errors.push(`Duplicate gig id: ${gig.id}`);
    if (gig.payout.min > gig.payout.max) {
      errors.push(`Gig ${gig.id} has min payout > max payout`);
    }
    gigIds.add(gig.id);
  }

  for (const artist of artists) {
    if (artistIds.has(artist.id)) errors.push(`Duplicate artist id: ${artist.id}`);
    if (!cityIds.has(artist.homeCityId)) {
      errors.push(`Artist ${artist.id} references unknown homeCityId: ${artist.homeCityId}`);
    }
    if (artist.rosterOwnerId !== null && !ownerIds.has(artist.rosterOwnerId)) {
      errors.push(`Artist ${artist.id} references unknown rosterOwnerId: ${artist.rosterOwnerId}`);
    }
    if (artist.unlock?.minOwnerTrust && !ownerIds.has(artist.unlock.minOwnerTrust.ownerId)) {
      errors.push(
        `Artist ${artist.id} unlock references unknown ownerId: ${artist.unlock.minOwnerTrust.ownerId}`,
      );
    }
    artistIds.add(artist.id);
  }

  return { ok: errors.length === 0, errors };
}
