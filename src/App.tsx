import { useState } from 'react';
import { EventModal } from './components/EventModal';
import { GameHud } from './components/GameHud';
import { SceneBanner } from './components/SceneBanner';
import { WeekSummaryModal } from './components/WeekSummaryModal';
import { Win95MainWindow, type WindowView } from './components/Win95MainWindow';
import { getExtraGigById } from './engine';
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

  // Live 0–10 energy calculation mirroring the player's planned week
  const selectedGig = staged.extraGigId ? getExtraGigById(staged.extraGigId) : undefined;
  let energyCommitted = 0;
  if (game.prisonWeeksRemaining === 0) {
    if (staged.workBaseShift) energyCommitted += 3;
    if (selectedGig) energyCommitted += Math.max(1, Math.round(selectedGig.energyCost / 10));
    if (staged.showBooking) energyCommitted += 2;
    if (staged.enrollStudyId) energyCommitted += 1;
    if (staged.mendRelationOwnerId || staged.sabotageOwnerId) energyCommitted += 1;
    if (staged.restThisWeek) energyCommitted = Math.max(0, energyCommitted - 2);
  }
  const energyAvailable = Math.max(0, Math.min(10, 10 - energyCommitted));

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

      <main className="flex-1 flex flex-col pb-2.5">
        <Win95MainWindow
          game={game}
          staged={staged}
          view={view}
          energyAvailable={energyAvailable}
          onChangeView={setView}
          onUpdateStaged={updateStaged}
        />

        <div className="px-3 pt-2.5 mt-auto">
          <button
            type="button"
            disabled={game.isDead}
            onClick={handleCloseWeek}
            className="cta-close-week w-full py-3 font-pixel text-2xl font-bold tracking-wide flex items-center justify-center gap-2"
          >
            <span>Cerrar semana</span>
            <span className="text-[#ffd93b]" aria-hidden="true">
              »
            </span>
          </button>
        </div>
      </main>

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
