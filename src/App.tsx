import { useState } from 'react';
import { CalendarDays, Map, Newspaper, Users } from 'lucide-react';
import { EventModal } from './components/EventModal';
import { GameHud } from './components/GameHud';
import { SceneBanner } from './components/SceneBanner';
import { WeekSummaryModal } from './components/WeekSummaryModal';
import { Win95MainWindow, type WindowView } from './components/Win95MainWindow';
import {
  ARTIST_ECOSYSTEM_CONFIG,
  ECONOMY_CONFIG,
  NPC_ALLIANCE_CONFIG,
  STUDY_CATALOG,
  getExtraGigById,
} from './engine';
import { useGameStore } from './store/useGameStore';

export function App() {
  const {
    game,
    staged,
    lastWeekSummary,
    updateStaged,
    advanceWeek,
    dismissWeekSummary,
    chooseEventOption,
    resolveAmbush,
    resetGame,
  } = useGameStore();

  const [view, setView] = useState<WindowView>('home');
  const [showNewGame, setShowNewGame] = useState(false);
  const [showAmbush, setShowAmbush] = useState(false);

  // Live persistent energy calculation (reflects real carried-over game.energy!)
  const baseEnergyPts = Math.round(game.energy / 10);
  const selectedGig = staged.extraGigId ? getExtraGigById(staged.extraGigId) : undefined;
  const activeCourse =
    STUDY_CATALOG.find((c) => c.id === (staged.enrollStudyId ?? game.activeStudyId)) ?? null;

  let energyCommitted = 0;
  if (game.prisonWeeksRemaining === 0) {
    if (staged.workBaseShift) energyCommitted += Math.round(ECONOMY_CONFIG.baseShiftEnergyCost / 10);
    if (selectedGig) energyCommitted += Math.max(1, Math.round(selectedGig.energyCost / 10));
    energyCommitted += (staged.showBookings?.length ?? 0) * Math.round(ECONOMY_CONFIG.showEnergyCost / 10);
    if (activeCourse) energyCommitted += Math.max(1, Math.round(activeCourse.weeklyEnergyCost / 10));
    if (staged.inviteOwnerId) energyCommitted += Math.round(ECONOMY_CONFIG.contactInviteEnergyCost / 10);
    if (staged.sabotageOwnerId) energyCommitted += Math.round(ECONOMY_CONFIG.sabotageEnergyCost / 10);
    if (staged.mendRelationOwnerId) energyCommitted += Math.round(ECONOMY_CONFIG.mendRelationEnergyCost / 10);
    if (staged.allyOwnerId) energyCommitted += Math.round(NPC_ALLIANCE_CONFIG.energyCost / 10);
    if (staged.tourArtistId && staged.tourTargetCityId) energyCommitted += Math.round(ARTIST_ECOSYSTEM_CONFIG.tourEnergyCost / 10);
    if (staged.collabArtistIds) energyCommitted += Math.round(ARTIST_ECOSYSTEM_CONFIG.collabEnergyCost / 10);
    if (staged.scoutArtist) energyCommitted += Math.round(ARTIST_ECOSYSTEM_CONFIG.scoutEnergyCost / 10);
  }
  const energyAvailable = Math.max(0, Math.min(10, baseEnergyPts - energyCommitted));
  const hasUnreadAlert = game.weeklyDigest.some(
    (h) => h.severity === 'critico' || h.severity === 'alerta',
  );

  const handleCloseWeek = () => {
    advanceWeek();
    setView('home');
  };

  return (
    <div className="game-shell">
      <GameHud
        game={game}
        energyAvailable={energyAvailable}
        energyCommitted={energyCommitted}
        onOpenAmbushModal={() => setShowAmbush(true)}
      />

      <SceneBanner
        game={game}
        onOpenDiario={() => setView(view === 'diario' ? 'home' : 'diario')}
        onOpenLibro={() => setView(view === 'libro' ? 'home' : 'libro')}
        onOpenBots={() => setView(view === 'bots' ? 'home' : 'bots')}
        onOpenNewGame={() => setShowNewGame(true)}
      />

      <main className="flex-1 flex flex-col pb-2">
        <Win95MainWindow
          game={game}
          staged={staged}
          view={view}
          energyAvailable={energyAvailable}
          onChangeView={setView}
          onUpdateStaged={updateStaged}
        />

        <div className="px-3 pt-2 mt-auto">
          <button
            type="button"
            disabled={game.isDead}
            onClick={handleCloseWeek}
            className="cta-close-week w-full py-2.5 font-pixel text-2xl font-bold tracking-wide flex items-center justify-center gap-2"
          >
            <span>Cerrar semana</span>
            <span className="text-[#ffd23f]" aria-hidden="true">
              »
            </span>
          </button>
        </div>
      </main>

      {/* Bottom 4-button retro navigation dock inspired by Mockup #3 */}
      <nav aria-label="Navegación principal" className="bottom-nav-dock">
        <button
          type="button"
          onClick={() => setView('home')}
          className={`bottom-nav-btn ${view === 'home' || view === 'laburar' || view === 'capacitarse' || view === 'fecha' || view === 'barra' ? 'bottom-nav-btn-active' : ''}`}
        >
          <CalendarDays className="w-4 h-4" aria-hidden="true" />
          <span>Agenda</span>
        </button>
        <button
          type="button"
          onClick={() => setView('mapa')}
          className={`bottom-nav-btn ${view === 'mapa' ? 'bottom-nav-btn-active' : ''}`}
        >
          <Map className="w-4 h-4" aria-hidden="true" />
          <span>Mapa</span>
        </button>
        <button
          type="button"
          onClick={() => setView('contactos')}
          className={`bottom-nav-btn ${view === 'contactos' ? 'bottom-nav-btn-active' : ''}`}
        >
          <Users className="w-4 h-4" aria-hidden="true" />
          <span>Contactos</span>
        </button>
        <button
          type="button"
          onClick={() => setView('diario')}
          className={`bottom-nav-btn ${view === 'diario' ? 'bottom-nav-btn-active' : ''}`}
        >
          <Newspaper className="w-4 h-4" aria-hidden="true" />
          <span>Prensa</span>
          {hasUnreadAlert && view !== 'diario' && (
            <span
              className="absolute top-1 right-1.5 w-4 h-4 bg-[#ff2e93] text-white border border-[#090e1d] text-[10px] font-bold flex items-center justify-center leading-none"
              aria-label="Hay alertas en prensa"
            >
              !
            </span>
          )}
        </button>
      </nav>

      <WeekSummaryModal
        summary={lastWeekSummary}
        blockedByOtherModal={Boolean(game.pendingEvent) || game.isDead || showAmbush}
        onDismiss={dismissWeekSummary}
      />

      <EventModal
        game={game}
        showNewGame={showNewGame}
        showAmbush={showAmbush}
        onCloseNewGame={() => setShowNewGame(false)}
        onCloseAmbush={() => setShowAmbush(false)}
        onChooseEventOption={chooseEventOption}
        onResolveAmbush={resolveAmbush}
        onResetGame={resetGame}
      />
    </div>
  );
}

export default App;
