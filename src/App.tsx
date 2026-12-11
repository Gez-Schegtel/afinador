// SPDX-License-Identifier: GPL-3.0-or-later
import {
  Suspense,
  lazy,
  useCallback,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  SECTION_LABELS,
  SECTION_ORDER,
  routeToHash,
  sectionRoute,
  type SectionId,
} from './navigation/routes';
import { useHashRoute } from './navigation/useHashRoute';
import { AppShellContext, type AppShellServices } from './shell/AppShell';
import { MetronomeProvider } from './shell/MetronomeContext';
import { useGlobalKeyboard } from './shell/useGlobalKeyboard';
import { KeyboardShortcutsModal } from './components/KeyboardShortcutsModal';
import { PwaUpdateBanner } from './components/PwaUpdateBanner';
import {
  MetronomeMiniBar,
  MetronomeNavStatus,
} from './components/metronome/MetronomeMiniBar';
import { TunerSection } from './sections/TunerSection';

// Acordes, Metrónomo y Tablaturas se cargan bajo demanda para no agrandar el arranque del afinador.
const ChordsSection = lazy(() => import('./sections/ChordsSection'));
const MetronomeSection = lazy(() => import('./sections/MetronomeSection'));
const TabsSection = lazy(() => import('./sections/TabsSection'));

const SECTION_TITLES: Readonly<Record<SectionId, string>> = {
  tuner: 'Afinador cromático',
  chords: 'Acordes',
  metronome: 'Metrónomo',
  tabs: 'Tablaturas',
};

export function App() {
  const [route, navigate] = useHashRoute();
  const [subtitleEl, setSubtitleEl] = useState<HTMLElement | null>(null);
  const [actionsEl, setActionsEl] = useState<HTMLElement | null>(null);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const spaceActionRef = useRef<(() => void) | null>(null);

  const setSpaceAction = useCallback((action: (() => void) | null) => {
    spaceActionRef.current = action;
  }, []);

  useGlobalKeyboard(spaceActionRef);

  const services = useMemo<AppShellServices>(
    () => ({
      headerSubtitleEl: subtitleEl,
      headerActionsEl: actionsEl,
      setSpaceAction,
      navigate,
    }),
    [subtitleEl, actionsEl, setSpaceAction, navigate]
  );

  return (
    <AppShellContext.Provider value={services}>
      <MetronomeProvider>
      <div className="pedal-chassis" data-section={route.section}>
        <header className="pedal-header">
          <div className="brand">
            <h1 className="brand-heading">
              <span className="brand-logo" aria-hidden="true" />
              <span className="visually-hidden">
                Endurend Musical Gadgets: {SECTION_TITLES[route.section]}
              </span>
            </h1>
            <p className="brand-subtitle" ref={setSubtitleEl} />
          </div>
          <div className="pedal-header-right-cluster">
            <div className="header-right" ref={setActionsEl} />
            <button
              type="button"
              className="chip-btn shortcuts-trigger-btn"
              aria-haspopup="dialog"
              aria-label="Atajos de teclado"
              onClick={() => setShowShortcuts(true)}
            >
              {/* En celulares angostos se lee «Atajos» para que la cabecera entre en una línea (Spec 042). */}
              Atajos<span className="shortcuts-trigger-extra"> de teclado</span>
            </button>
          </div>
        </header>

        <nav className="section-nav" aria-label="Secciones">
          {SECTION_ORDER.map((section) => {
            const active = route.section === section;
            return (
              <a
                key={section}
                href={routeToHash(sectionRoute(section))}
                className={`section-nav-btn ${active ? 'is-active' : ''}`}
                aria-current={active ? 'page' : undefined}
              >
                {SECTION_LABELS[section]}
                {section === 'metronome' && <MetronomeNavStatus />}
              </a>
            );
          })}
        </nav>

        <MetronomeMiniBar section={route.section} />
        <PwaUpdateBanner />

        <Suspense fallback={<p className="section-loading">Cargando…</p>}>
          {route.section === 'tuner' && <TunerSection />}
          {route.section === 'chords' && (
            <ChordsSection tab={route.tab} dictionaryParams={route.params} />
          )}
          {route.section === 'metronome' && <MetronomeSection />}
          {route.section === 'tabs' && (
            <TabsSection subRoute={route.subRoute} scaleParams={route.params} />
          )}
        </Suspense>
      </div>
      {showShortcuts && (
        <KeyboardShortcutsModal route={route} onClose={() => setShowShortcuts(false)} />
      )}
      </MetronomeProvider>
    </AppShellContext.Provider>
  );
}

export default App;
