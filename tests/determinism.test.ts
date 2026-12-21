import { describe, expect, it } from 'vitest';
import { createInitialGameState, resolveEventChoice, resolveWeek } from '../src/engine';
import type { WeeklyDecisions } from '../src/types';

describe('Engine determinism', () => {
  it('produces identical state transitions given identical seed and decisions', () => {
    const plan: WeeklyDecisions[] = [
      { workBaseShift: true, extraGigId: 'gig_legal_volanteo' },
      {
        workBaseShift: true,
        extraGigId: 'gig_border_reventa_vip',
        showBooking: { venueId: 'cba_club_sanvicente', artistId: 'art_cba_los_de_la_cuadra' },
      },
      { workBaseShift: true, extraGigId: 'gig_legal_carga_sonido', enrollStudyId: 'study_gestion_bar' },
      { workBaseShift: true, extraGigId: 'gig_legal_volanteo' },
    ];

    let a = createInitialGameState(777777, 'cordoba');
    let b = createInitialGameState(777777, 'cordoba');

    for (const decisions of plan) {
      if (a.pendingEvent) a = resolveEventChoice(a, a.pendingEvent.opciones[0]!.id);
      if (b.pendingEvent) b = resolveEventChoice(b, b.pendingEvent.opciones[0]!.id);
      a = resolveWeek(a, decisions);
      b = resolveWeek(b, decisions);
    }

    expect(a).toEqual(b);
  });

  it('produces different luck factors across different seeds', () => {
    const decisions: WeeklyDecisions = {
      workBaseShift: true,
      showBooking: { venueId: 'cba_bar_esquina_alberdi', artistId: 'art_cba_los_de_la_cuadra' },
    };
    const r1 = resolveWeek(createInitialGameState(101, 'cordoba'), decisions).lastShowReport;
    const r2 = resolveWeek(createInitialGameState(202, 'cordoba'), decisions).lastShowReport;

    expect(r1).not.toBeNull();
    expect(r2).not.toBeNull();
    expect(r1!.luckFactor).not.toBe(r2!.luckFactor);
  });
});
