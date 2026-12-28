import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GameCanvas } from './components/GameCanvas';
import { HUD, ScreenPhase } from './components/HUD';
import { GameAudioEngine, RadioStatusUpdate } from './game/audio';
import { getDefaultLanUrl, LanBetaClient, LanStatus } from './game/lanClient';
import {
  HERO_CHARACTERS,
  HudSnapshot,
  SubtitleState,
  TimeOfDay,
  TouchInputState,
  TrainType,
  WeaponKind,
} from './game/types';

export default function App() {
  const [phase, setPhase] = useState<ScreenPhase>('splash');
  const [splashProgress, setSplashProgress] = useState(0);
  const [activeHeroIndex, setActiveHeroIndex] = useState(0);
  const [selectedWeapon, setSelectedWeapon] = useState<WeaponKind>('fists');
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>('sunset');
  const [muted, setMuted] = useState(false);
  const [subtitle, setSubtitle] = useState<SubtitleState | null>(null);
  const [phoneOpen, setPhoneOpen] = useState(false);

  const [radioStatus, setRadioStatus] = useState<RadioStatusUpdate>({
    station: null,
    playing: false,
    loading: false,
    error: null,
    stations: [],
  });

  const [lanStatus, setLanStatus] = useState<LanStatus>({
    connected: false,
    connecting: false,
    room: 'dymerka',
    serverUrl: getDefaultLanUrl(),
    error: null,
    players: [],
  });

  const [hud, setHud] = useState<HudSnapshot>({
    district: 'Центр · Велика Димерка',
    playerX: 0,
    playerZ: 30,
    playerYaw: Math.PI,
    speedKmh: 0,
    inVehicle: false,
    onBike: false,
    wheelieActive: false,
    vehicleName: null,
    ridingTrain: false,
    trainRideMode: 'inside',
    trainX: -165,
    trainZ: -20,
    trainType: 'elektrychka',
    trainName: 'Електричка ЕР9М',
    trainSpeedKmh: 0,
    trainState: 'cruising',
    actionPrompt: null,
    actionKind: null,
    flowersPlaced: false,
    wantedStars: 0,
    wantedCooldown: 0,
    bustedNotice: null,
    batteryLevel: 100,
    isCharging: false,
    chargingSource: null,
    wifiBars: 4,
    nearRouter: false,
    inStrangerHouse: false,
    scoreKolos: 0,
    cash: 250,
    playerHp: 100,
    weapon: 'fists',
    stuntBonusText: null,
    policeCallAlert: null,
    ambulanceActive: false,
    heroMarkers: [],
    cars: [],
  });

  const subtitleTimerRef = useRef<number | null>(null);
  const selectedWeaponRef = useRef<WeaponKind>('fists');
  const touchInputRef = useRef<TouchInputState>({
    moveX: 0,
    moveY: 0,
    lookDeltaX: 0,
    lookDeltaY: 0,
    sprint: false,
    jumpQueued: false,
    actionQueued: false,
    hornQueued: false,
    attackQueued: false,
    trainModeToggleQueued: false,
    wheelieHeld: false,
  });
  const teleportTargetRef = useRef<{ x: number; z: number } | null>(null);
  const clearWantedRef = useRef<boolean>(false);
  const summonTrainRef = useRef<TrainType | 'random' | null>(null);

  const handleSelectWeapon = useCallback((w: WeaponKind) => {
    selectedWeaponRef.current = w;
    setSelectedWeapon(w);
  }, []);

  const audio = useMemo(() => {
    const engine = new GameAudioEngine(
      (speaker, text) => {
        setSubtitle({ speaker, text, id: Date.now() });
        if (subtitleTimerRef.current !== null) {
          window.clearTimeout(subtitleTimerRef.current);
        }
        subtitleTimerRef.current = window.setTimeout(() => {
          setSubtitle(null);
        }, 4200);
      },
      (update) => {
        setRadioStatus(update);
      },
    );
    return engine;
  }, []);

  const lanClient = useMemo(
    () =>
      new LanBetaClient((status) => {
        setLanStatus(status);
      }),
    [],
  );

  useEffect(() => {
    setRadioStatus({
      station: audio.getCurrentStation(),
      playing: false,
      loading: false,
      error: null,
      stations: audio.getRadioStations(),
    });
    void audio.fetchLiveUkrainianStations();
  }, [audio]);

  const handleLoadProgress = useCallback((pct: number) => {
    setSplashProgress((prev) => Math.max(prev, Math.min(100, pct)));
  }, []);

  const handleEngineReady = useCallback(() => {
    setSplashProgress(100);
    setPhase((cur) => {
      if (cur === 'splash') {
        audio.startLobbyMusic();
        return 'lobby';
      }
      return cur;
    });
  }, [audio]);

  useEffect(() => {
    if (phase !== 'splash') return;
    // Safety cap in case a slow device takes longer to report first frame
    const fallback = window.setTimeout(() => {
      setSplashProgress(100);
      setPhase((cur) => (cur === 'splash' ? 'lobby' : cur));
      audio.startLobbyMusic();
    }, 3800);
    return () => window.clearTimeout(fallback);
  }, [phase, audio]);

  useEffect(() => {
    if (phase === 'lobby') {
      audio.startLobbyMusic();
    }
  }, [phase, audio]);

  // Toggle phone with 'M' or 'P' key
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }
      if (phase === 'playing' && (e.code === 'KeyM' || e.code === 'KeyP')) {
        setPhoneOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase]);

  useEffect(() => {
    return () => {
      if (subtitleTimerRef.current !== null) {
        window.clearTimeout(subtitleTimerRef.current);
      }
      lanClient.disconnect(true);
      audio.dispose();
    };
  }, [audio, lanClient]);

  const handleSkipSplash = useCallback(() => {
    audio.unlock();
    setPhase('lobby');
    audio.startLobbyMusic();
  }, [audio]);

  const handleEnsureLobbyAudio = useCallback(() => {
    audio.unlock();
    if (phase === 'lobby') {
      audio.startLobbyMusic();
    }
  }, [audio, phase]);

  const handleSelectHero = useCallback(
    (idx: number) => {
      if (idx < 0 || idx >= HERO_CHARACTERS.length) return;
      setActiveHeroIndex(idx);
      audio.unlock();
      if (phase === 'playing') {
        const hero = HERO_CHARACTERS[idx];
        audio.speak(hero.name, hero.greeting, hero.voicePitch, hero.voiceRate);
      } else if (phase === 'lobby') {
        audio.startLobbyMusic();
      }
    },
    [audio, phase],
  );

  const handleStartGame = useCallback(() => {
    audio.unlock();
    audio.stopLobbyMusic(800);
    setPhase('playing');
    const hero = HERO_CHARACTERS[activeHeroIndex];
    audio.speak(hero.name, hero.greeting, hero.voicePitch, hero.voiceRate);

    try {
      const isTouch =
        'ontouchstart' in window || (navigator.maxTouchPoints ?? 0) > 0;
      if (isTouch && document.documentElement.requestFullscreen) {
        void document.documentElement
          .requestFullscreen()
          .then(() => {
            const scrOrient = screen.orientation as unknown as {
              lock?: (mode: string) => Promise<void>;
            };
            if (scrOrient?.lock) {
              return scrOrient.lock('landscape').catch(() => {});
            }
          })
          .catch(() => {});
      }
    } catch {
      // ignore
    }
  }, [activeHeroIndex, audio]);

  const handleToggleMute = useCallback(() => {
    audio.unlock();
    const next = !muted;
    setMuted(next);
    audio.setMuted(next);
    if (!next && phase === 'lobby') {
      audio.startLobbyMusic();
    }
  }, [audio, muted, phase]);

  const handleTeleport = useCallback(
    (x: number, z: number, label: string) => {
      audio.unlock();
      teleportTargetRef.current = { x, z };
      const hero = HERO_CHARACTERS[activeHeroIndex];
      audio.speak(
        hero.name,
        `Переходимо: ${label}.`,
        hero.voicePitch,
        hero.voiceRate,
      );
    },
    [activeHeroIndex, audio],
  );

  const handleConnectLan = useCallback(
    (url: string, room: string) => {
      const hero = HERO_CHARACTERS[activeHeroIndex];
      lanClient.connect(url, room, hero.name, activeHeroIndex);
    },
    [activeHeroIndex, lanClient],
  );

  const handleDisconnectLan = useCallback(() => {
    lanClient.disconnect(false);
  }, [lanClient]);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#0b0f19]">
      <GameCanvas
        activeHeroIndex={activeHeroIndex}
        timeOfDay={timeOfDay}
        started={phase === 'playing'}
        audio={audio}
        lanClient={lanClient}
        touchInputRef={touchInputRef}
        selectedWeaponRef={selectedWeaponRef}
        onHudUpdate={setHud}
        onSelectHero={handleSelectHero}
        onSelectWeapon={handleSelectWeapon}
        onLoadProgress={handleLoadProgress}
        onReady={handleEngineReady}
        teleportTargetRef={teleportTargetRef}
        clearWantedRef={clearWantedRef}
        summonTrainRef={summonTrainRef}
      />
      <HUD
        phase={phase}
        splashProgress={splashProgress}
        activeHeroIndex={activeHeroIndex}
        selectedWeapon={selectedWeapon}
        timeOfDay={timeOfDay}
        muted={muted}
        hud={hud}
        subtitle={subtitle}
        radioStatus={radioStatus}
        lanStatus={lanStatus}
        phoneOpen={phoneOpen}
        setPhoneOpen={setPhoneOpen}
        touchInputRef={touchInputRef}
        onSkipSplash={handleSkipSplash}
        onStartGame={handleStartGame}
        onSelectHero={handleSelectHero}
        onSelectWeapon={handleSelectWeapon}
        onChangeTimeOfDay={setTimeOfDay}
        onToggleMute={handleToggleMute}
        onTeleport={handleTeleport}
        onEnsureLobbyAudio={handleEnsureLobbyAudio}
        onToggleRadio={() => audio.toggleRadio()}
        onSelectRadioStation={(idx) => audio.startRadio(idx)}
        onPrevRadio={() => audio.prevRadioStation()}
        onNextRadio={() => audio.nextRadioStation()}
        onClearWanted={() => {
          clearWantedRef.current = true;
        }}
        onSummonTrain={(type) => {
          audio.unlock();
          summonTrainRef.current = type;
        }}
        onConnectLan={handleConnectLan}
        onDisconnectLan={handleDisconnectLan}
      />
    </main>
  );
}
