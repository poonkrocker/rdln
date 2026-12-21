import { useState } from 'react';
import { ActionPlannerPanel } from './components/ActionPlannerPanel';
import { CityMapPanel } from './components/CityMapPanel';
import { EventModal } from './components/EventModal';
import { LedgerTable } from './components/LedgerTable';
import { RivalsAndStatsPanel } from './components/RivalsAndStatsPanel';
import { TopStatusBar } from './components/TopStatusBar';
import { WorldDigestPanel } from './components/WorldDigestPanel';
import { getCityById } from './engine';
import { useGameStore } from './store/useGameStore';

type ActiveTab = 'planner' | 'map' | 'world' | 'rivals' | 'ledger';

const TABS: Array<{ id: ActiveTab; label: string }> = [
  { id: 'planner', label: 'Agenda Semanal' },
  { id: 'map', label: 'Mapa y Locales' },
  { id: 'world', label: 'Boletín y Plazas' },
  { id: 'rivals', label: 'Rivales y Carrera' },
  { id: 'ledger', label: 'Libro Contable' },
];

export function App() {
  const {
    game,
    staged,
    updateStaged,
    advanceWeek,
    chooseEventOption,
    resolveAmbush,
    quickBuyVenue,
    quickBuyLot,
    quickInvestPermit,
    quickTravelToCity,
    quickStartStudy,
    quickSabotageOwner,
    quickMendOwner,
    resetGame,
  } = useGameStore();

  const [activeTab, setActiveTab] = useState<ActiveTab>('planner');
  const [showNewGame, setShowNewGame] = useState(false);
  const [showAmbush, setShowAmbush] = useState(false);

  const activeCity = getCityById(game.activeCityId);

  const handleSelectVenueForShow = (venueId: string) => {
    const firstArtist = game.artists.find((a) => a.stage !== 'retirado');
    updateStaged({
      showBooking: {
        venueId,
        artistId: staged.showBooking?.artistId ?? firstArtist?.id ?? '',
        ticketPriceFactor: staged.showBooking?.ticketPriceFactor ?? 1,
      },
    });
    setActiveTab('planner');
  };

  return (
    <div
      className="min-h-screen p-2.5 sm:p-4 max-w-6xl mx-auto flex flex-col gap-3"
      style={
        activeCity
          ? ({ '--accent-city': activeCity.ui.color_acento } as React.CSSProperties)
          : undefined
      }
    >
      <TopStatusBar
        game={game}
        onOpenNewGame={() => setShowNewGame(true)}
        onOpenAmbushModal={() => setShowAmbush(true)}
      />

      {/* Main Window Shell with Accessible Single-Row Tabs */}
      <main className="tycoon-window flex-1 flex flex-col overflow-hidden">
        <div role="tablist" aria-label="Vistas principales de gestión" className="tycoon-tablist">
          {TABS.map((tab) => {
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                id={`tab-${tab.id}`}
                aria-selected={selected}
                tabIndex={selected ? 0 : -1}
                onClick={() => setActiveTab(tab.id)}
                onKeyDown={(e) => {
                  const idx = TABS.findIndex((t) => t.id === tab.id);
                  if (e.key === 'ArrowRight') {
                    e.preventDefault();
                    const next = TABS[(idx + 1) % TABS.length]!;
                    setActiveTab(next.id);
                  } else if (e.key === 'ArrowLeft') {
                    e.preventDefault();
                    const prev = TABS[(idx - 1 + TABS.length) % TABS.length]!;
                    setActiveTab(prev.id);
                  }
                }}
                className="tycoon-tab"
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div
          role="tabpanel"
          aria-labelledby={`tab-${activeTab}`}
          className="p-3 flex-1 bg-[#efe8d8]"
        >
          {activeTab === 'planner' && (
            <ActionPlannerPanel
              game={game}
              staged={staged}
              onUpdateStaged={updateStaged}
              onAdvanceWeek={() => advanceWeek()}
            />
          )}

          {activeTab === 'map' && (
            <CityMapPanel
              game={game}
              stagedVenueId={staged.purchaseVenueId}
              stagedLotId={staged.purchaseLotId}
              stagedPermitId={staged.investPermitLotId}
              onToggleBuyVenue={quickBuyVenue}
              onToggleBuyLot={quickBuyLot}
              onToggleInvestPermit={quickInvestPermit}
              onSelectVenueForShow={handleSelectVenueForShow}
            />
          )}

          {activeTab === 'world' && (
            <WorldDigestPanel
              game={game}
              stagedTravelCityId={staged.travelToCityId}
              onToggleTravel={quickTravelToCity}
            />
          )}

          {activeTab === 'rivals' && (
            <RivalsAndStatsPanel
              game={game}
              stagedStudyId={staged.enrollStudyId}
              stagedSabotageId={staged.sabotageOwnerId}
              stagedMendId={staged.mendRelationOwnerId}
              onToggleStudy={quickStartStudy}
              onToggleSabotage={quickSabotageOwner}
              onToggleMend={quickMendOwner}
            />
          )}

          {activeTab === 'ledger' && <LedgerTable entries={game.transactionLog} />}
        </div>
      </main>

      <footer className="text-[11px] text-[#525d6b] flex flex-wrap items-center justify-between gap-2 px-1">
        <span>
          El Rey de la Noche · v0.1.0 (GDD v3.4) · Semilla <code className="font-mono-num">{game.rngSeed}</code>
        </span>
        <span>
          Persistencia local lista para Capacitor · Motor determinista en TypeScript
        </span>
      </footer>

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
