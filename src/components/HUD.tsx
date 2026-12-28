import React, { useEffect, useRef, useState } from 'react';
import {
  Volume2,
  VolumeX,
  Sun,
  Sunset,
  Moon,
  Maximize2,
  Train,
  Car,
  MessageCircle,
  Flower2,
  Compass,
  Gamepad2,
  Play,
  Pause,
  Music,
  Smartphone,
  Radio,
  SkipBack,
  SkipForward,
  Star,
  ShieldAlert,
  Wifi,
  X,
  MapPin,
  Battery,
  BatteryCharging,
  Zap,
  ShoppingBag,
  ShieldCheck,
  Home,
  Shuffle,
  Bike,
  Snowflake,
  Heart,
  Swords,
  Ambulance,
  ArrowUp,
  LogOut,
  Bell,
  Megaphone,
  Footprints,
} from 'lucide-react';
import {
  HERO_CHARACTERS,
  HudSnapshot,
  SubtitleState,
  TimeOfDay,
  TouchInputState,
  TRAIN_TYPE_NAMES,
  TrainType,
  WEAPON_NAMES,
  WeaponKind,
} from '../game/types';
import { RadioStatusUpdate } from '../game/audio';
import { LanStatus } from '../game/lanClient';

export type ScreenPhase = 'splash' | 'lobby' | 'playing';
type PhoneTab = 'radio' | 'map' | 'police' | 'lan';

const WEAPON_SHORT_LABELS: Record<WeaponKind, string> = {
  fists: 'Кулаки',
  club: 'Ключка',
  bat: 'Бита',
  blade: 'Макет-ніж',
  pistol: 'Бластер',
};

const WEAPON_ORDER: WeaponKind[] = ['fists', 'club', 'bat', 'blade', 'pistol'];

interface HUDProps {
  phase: ScreenPhase;
  splashProgress: number;
  activeHeroIndex: number;
  selectedWeapon: WeaponKind;
  timeOfDay: TimeOfDay;
  muted: boolean;
  hud: HudSnapshot;
  subtitle: SubtitleState | null;
  radioStatus: RadioStatusUpdate;
  lanStatus: LanStatus;
  phoneOpen: boolean;
  setPhoneOpen: React.Dispatch<React.SetStateAction<boolean>>;
  touchInputRef: React.MutableRefObject<TouchInputState>;
  onSkipSplash: () => void;
  onStartGame: () => void;
  onSelectHero: (idx: number) => void;
  onSelectWeapon: (w: WeaponKind) => void;
  onChangeTimeOfDay: (mode: TimeOfDay) => void;
  onToggleMute: () => void;
  onTeleport: (x: number, z: number, label: string) => void;
  onEnsureLobbyAudio: () => void;
  onToggleRadio: () => void;
  onSelectRadioStation: (idx: number) => void;
  onPrevRadio: () => void;
  onNextRadio: () => void;
  onClearWanted: () => void;
  onSummonTrain: (type: TrainType | 'random') => void;
  onConnectLan: (url: string, room: string) => void;
  onDisconnectLan: () => void;
}

const SPLASH_LOGO_URL =
  '/assets/aistudio/media_e113385cff6507f41ebff1c65f9d3c78_e113385c.png';

export const HUD: React.FC<HUDProps> = ({
  phase,
  splashProgress,
  activeHeroIndex,
  selectedWeapon,
  timeOfDay,
  muted,
  hud,
  subtitle,
  radioStatus,
  lanStatus,
  phoneOpen,
  setPhoneOpen,
  touchInputRef,
  onSkipSplash,
  onStartGame,
  onSelectHero,
  onSelectWeapon,
  onChangeTimeOfDay,
  onToggleMute,
  onTeleport,
  onEnsureLobbyAudio,
  onToggleRadio,
  onSelectRadioStation,
  onPrevRadio,
  onNextRadio,
  onClearWanted,
  onSummonTrain,
  onConnectLan,
  onDisconnectLan,
}) => {
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const [showTouchPad, setShowTouchPad] = useState(false);
  const [isPortrait, setIsPortrait] = useState(false);
  const [sprintLocked, setSprintLocked] = useState(false);
  const [stickOffset, setStickOffset] = useState({ x: 0, y: 0 });
  const [phoneTab, setPhoneTab] = useState<PhoneTab>('radio');
  const [mapZoom, setMapZoom] = useState<'village' | 'world'>('village');
  const [lanUrlInput, setLanUrlInput] = useState(lanStatus.serverUrl);
  const [lanRoomInput, setLanRoomInput] = useState(lanStatus.room);

  const stickPointerId = useRef<number | null>(null);
  const stickCenter = useRef({ x: 0, y: 0 });
  const stickYRef = useRef(0);
  const pedalYRef = useRef(0);
  const [gasPressed, setGasPressed] = useState(false);
  const [brakePressed, setBrakePressed] = useState(false);
  const lookPointerId = useRef<number | null>(null);
  const lastLookPos = useRef({ x: 0, y: 0 });

  useEffect(() => {
    if (!hud.inVehicle) {
      pedalYRef.current = 0;
      setGasPressed(false);
      setBrakePressed(false);
      touchInputRef.current.moveY = stickYRef.current;
    }
  }, [hud.inVehicle, touchInputRef]);

  const syncMoveY = () => {
    touchInputRef.current.moveY = pedalYRef.current !== 0 ? pedalYRef.current : stickYRef.current;
  };

  useEffect(() => {
    const hasTouch =
      'ontouchstart' in window || (navigator.maxTouchPoints ?? 0) > 0;
    setIsTouchDevice(hasTouch);
    setShowTouchPad(hasTouch);

    const checkOrientation = () => {
      setIsPortrait(window.innerHeight > window.innerWidth * 1.15);
    };
    checkOrientation();
    window.addEventListener('resize', checkOrientation);
    return () => window.removeEventListener('resize', checkOrientation);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        const scrOrient = screen.orientation as unknown as {
          lock?: (mode: string) => Promise<void>;
        };
        if (scrOrient?.lock) {
          await scrOrient.lock('landscape').catch(() => {});
        }
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore
    }
  };

  const handleStickDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stickPointerId.current !== null) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    stickPointerId.current = e.pointerId;
    const rect = e.currentTarget.getBoundingClientRect();
    stickCenter.current = {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    };
    updateStick(e.clientX, e.clientY);
  };

  const handleStickMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== stickPointerId.current) return;
    updateStick(e.clientX, e.clientY);
  };

  const handleStickUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== stickPointerId.current) return;
    stickPointerId.current = null;
    setStickOffset({ x: 0, y: 0 });
    stickYRef.current = 0;
    touchInputRef.current.moveX = 0;
    syncMoveY();
    if (!sprintLocked) {
      touchInputRef.current.sprint = false;
    }
  };

  const updateStick = (cx: number, cy: number) => {
    const maxR = 46;
    let dx = cx - stickCenter.current.x;
    let dy = cy - stickCenter.current.y;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setStickOffset({ x: dx, y: dy });
    touchInputRef.current.moveX = dx / maxR;
    stickYRef.current = dy / maxR;
    syncMoveY();
    touchInputRef.current.sprint = sprintLocked || dist > maxR * 0.86;
  };

  const handleLookDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== null) return;
    lookPointerId.current = e.pointerId;
    lastLookPos.current = { x: e.clientX, y: e.clientY };
  };

  const handleLookMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== lookPointerId.current) return;
    const dx = e.clientX - lastLookPos.current.x;
    const dy = e.clientY - lastLookPos.current.y;
    lastLookPos.current = { x: e.clientX, y: e.clientY };
    touchInputRef.current.lookDeltaX += dx * 1.35;
    touchInputRef.current.lookDeltaY += dy * 1.2;
  };

  const handleLookUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== lookPointerId.current) return;
    lookPointerId.current = null;
  };

  // Village zoom range [-155, 155] -> [0, 120]
  const toVillageMap = (v: number) => ((v + 155) / 310) * 120;
  // Full 5x5 km map range [-2450, 2450] -> [0, 120]
  const toWorldMap = (v: number) => ((v + 2450) / 4900) * 120;
  const batteryPct = Math.max(0, Math.min(100, Math.round(hud.batteryLevel)));
  const wifiBars = Math.max(0, Math.min(4, Math.round(hud.wifiBars)));
  const activeControlInVehicleOrTrain = hud.inVehicle || hud.ridingTrain;

  // --- 1. INITIAL SPLASH SCREEN ---
  if (phase === 'splash') {
    return (
      <div
        onClick={onSkipSplash}
        className="fixed inset-0 z-40 flex flex-col items-center justify-center bg-white text-slate-900 cursor-pointer safe-hud-padding"
      >
        <div className="w-full max-w-md px-6 flex flex-col items-center">
          <img
            src={SPLASH_LOGO_URL}
            alt="Велика Димерка 3D Частина 2"
            referrerPolicy="no-referrer"
            className="w-full max-w-[320px] h-auto object-contain"
          />
          <div className="mt-4 text-center">
            <p className="font-display text-xl md:text-2xl font-extrabold tracking-tight text-slate-950">
              Велика Димерка 3D · Частина 2
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Для Android та Redmi · Завантаження селища, радіо й фізики...
            </p>
          </div>
          <div className="w-full max-w-xs h-2 bg-slate-200 rounded-full overflow-hidden mt-4">
            <div
              style={{ width: `${Math.min(100, Math.round(splashProgress))}%` }}
              className="h-full bg-amber-500 transition-[width] duration-100"
            />
          </div>
          <div className="mt-2 font-mono-tabular text-xs font-bold text-slate-600">
            {Math.min(100, Math.round(splashProgress))}%
          </div>
        </div>
      </div>
    );
  }

  // --- 2. LOBBY SCREEN ---
  if (phase === 'lobby') {
    return (
      <div
        onPointerDown={onEnsureLobbyAudio}
        className="fixed inset-0 z-30 flex items-center justify-center bg-[#090d16]/62 px-4 py-3 safe-hud-padding overflow-y-auto"
      >
        <div className="w-full max-w-3xl rounded-2xl gta-panel-gold p-4 md:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
            <div className="flex items-center gap-3">
              <img
                src={SPLASH_LOGO_URL}
                alt="Димерка"
                referrerPolicy="no-referrer"
                className="w-12 h-8 object-contain rounded-md bg-white p-0.5 shrink-0"
              />
              <div>
                <h1 className="font-display text-lg md:text-2xl font-extrabold tracking-tight text-white flex items-center gap-2">
                  <Snowflake className="w-5 h-5 text-sky-300 shrink-0" />
                  <span>Велика Димерка 3D · Зима</span>
                </h1>
                <p className="text-[11px] text-sky-200/95">
                  Зимовий вайб · Музика без слів · Електричка з зарядкою і зацепом · Велік + Вілі · Швидка 103
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1 rounded-lg bg-slate-900/90 border border-white/10 p-1">
                {(['sunset', 'day', 'night'] as TimeOfDay[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => onChangeTimeOfDay(mode)}
                    className={`px-2 py-1 rounded text-[11px] font-medium cursor-pointer transition-colors ${
                      timeOfDay === mode
                        ? 'bg-amber-500 text-slate-950 font-bold'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {mode === 'sunset' ? 'Захід' : mode === 'day' ? 'День' : 'Ніч'}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={onToggleMute}
                title="Музика лобі та звук"
                className="p-2 rounded-lg bg-slate-900/90 border border-white/10 text-amber-300 hover:bg-slate-800 cursor-pointer"
              >
                {muted ? (
                  <VolumeX className="w-4 h-4 text-rose-400" />
                ) : (
                  <Music className="w-4 h-4 text-emerald-400" />
                )}
              </button>
            </div>
          </div>

          <p className="text-xs text-slate-300 mt-3 mb-2">
            Оберіть героя (фото відображається прямо на голові у 3D грі):
          </p>

          <div className="grid grid-cols-4 gap-2.5">
            {HERO_CHARACTERS.map((hero, idx) => {
              const selected = idx === activeHeroIndex;
              return (
                <button
                  key={hero.id}
                  type="button"
                  onClick={() => onSelectHero(idx)}
                  className={`text-left rounded-xl p-2 border transition-colors cursor-pointer ${
                    selected
                      ? 'bg-amber-500/20 border-amber-400 text-white'
                      : 'bg-slate-900/75 border-white/10 text-slate-300 hover:border-white/30'
                  }`}
                >
                  <div className="aspect-square w-full overflow-hidden rounded-lg bg-slate-800">
                    <img
                      src={hero.photoUrl}
                      alt={hero.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="mt-1.5 font-display font-bold text-xs md:text-sm truncate">
                    {hero.name}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="mt-3 pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-300">
              <span className="inline-flex items-center gap-1 rounded-md bg-sky-500/15 border border-sky-400/30 px-2 py-1 text-sky-200">
                <Wifi className="w-3.5 h-3.5" />
                <span>LAN Бета:</span>
                {lanStatus.connected ? (
                  <strong className="text-emerald-400">У кімнаті ({lanStatus.players.length + 1})</strong>
                ) : (
                  <button
                    type="button"
                    onClick={() => onConnectLan(lanUrlInput, lanRoomInput)}
                    className="underline text-amber-300 hover:text-amber-200 cursor-pointer ml-1"
                  >
                    Підключити
                  </button>
                )}
              </span>
              <span className="text-slate-400 hidden md:inline">
                (Також є в Телефоні у грі)
              </span>
            </div>

            <button
              type="button"
              onClick={onStartGame}
              className="inline-flex items-center gap-2 px-8 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 active:scale-[0.98] text-slate-950 font-display font-extrabold text-base md:text-lg gta-btn-gold transition-transform whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Play className="w-5 h-5 fill-current" />
              <span>Гулять</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // --- 3. IN-GAME HUD ---
  return (
    <div className="fixed inset-0 z-10 pointer-events-none safe-hud-padding flex flex-col justify-between">
      {showTouchPad && !phoneOpen && (
        <div
          onPointerDown={handleLookDown}
          onPointerMove={handleLookMove}
          onPointerUp={handleLookUp}
          onPointerCancel={handleLookUp}
          className="fixed inset-y-0 right-0 w-1/2 pointer-events-auto z-0"
          aria-hidden="true"
        />
      )}

      {isPortrait && (
        <div className="fixed top-2 left-1/2 -translate-x-1/2 z-30 pointer-events-auto bg-[#0c101a]/92 border border-amber-400/40 rounded-lg px-3 py-1.5 text-[11px] text-amber-200 whitespace-nowrap">
          Поверніть Redmi горизонтально для повного 3D огляду
        </div>
      )}

      {hud.stuntBonusText && (
        <div className="fixed top-14 left-1/2 -translate-x-1/2 z-30 pointer-events-none bg-emerald-950/92 border border-emerald-400 rounded-xl px-4 py-1.5 text-xs md:text-sm font-extrabold text-emerald-200 shadow-lg">
          {hud.stuntBonusText}
        </div>
      )}

      {hud.policeCallAlert !== null && !hud.stuntBonusText && (
        <div className="fixed top-14 left-1/2 -translate-x-1/2 z-30 pointer-events-none bg-rose-950/92 border border-rose-400 rounded-xl px-4 py-1.5 text-xs md:text-sm font-bold text-rose-100 shadow-lg flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-rose-300 shrink-0" />
          <span>Виклик 102 через {hud.policeCallAlert.toFixed(1)}с</span>
        </div>
      )}

      {hud.bustedNotice && !hud.policeCallAlert && !hud.stuntBonusText && (
        <div className="fixed top-14 left-1/2 -translate-x-1/2 z-30 pointer-events-none bg-slate-950/92 border border-amber-400 rounded-xl px-4 py-1.5 text-xs md:text-sm font-bold text-amber-100 shadow-lg">
          {hud.bustedNotice}
        </div>
      )}

      {hud.inStrangerHouse && !hud.bustedNotice && hud.policeCallAlert === null && (
        <div className="fixed top-14 left-1/2 -translate-x-1/2 z-30 pointer-events-none bg-amber-950/92 border border-amber-400 rounded-xl px-4 py-1.5 text-xs md:text-sm font-bold text-amber-100 shadow-lg flex items-center gap-2">
          <Home className="w-4 h-4 text-amber-400 shrink-0" />
          <span>Чужа хата! Власник зараз вижене...</span>
        </div>
      )}

      {/* TOP BAR */}
      <div className="relative z-20 flex items-start justify-between gap-2">
        {/* TOP LEFT: District + Heroes */}
        <div className="pointer-events-auto flex flex-col gap-1.5">
          <div className="flex items-center gap-3 rounded-xl gta-panel px-3 py-1.5">
            <div>
              <div className="font-display font-bold text-xs md:text-sm text-white leading-tight flex flex-wrap items-center gap-2">
                <span>{hud.district}</span>
                <span className="text-[10px] font-mono-tabular text-emerald-300 bg-emerald-500/15 border border-emerald-400/30 rounded px-1.5 py-0.5">
                  {hud.cash}₴
                </span>
                <span className="inline-flex items-center gap-1 text-[10px] font-mono-tabular text-rose-200 bg-rose-500/15 border border-rose-400/30 rounded px-1.5 py-0.5">
                  <Heart className="w-2.5 h-2.5 fill-rose-400 text-rose-400" />
                  <span className="w-10 h-1.5 bg-slate-800 rounded-full overflow-hidden inline-block">
                    <span
                      style={{ width: `${Math.max(0, Math.min(100, hud.playerHp))}%` }}
                      className="block h-full bg-rose-400"
                    />
                  </span>
                  <span>{hud.playerHp}</span>
                </span>
                {hud.scoreKolos > 0 && (
                  <span className="text-[10px] font-mono-tabular text-amber-200 bg-amber-500/15 border border-amber-400/30 rounded px-1.5 py-0.5">
                    Голи: {hud.scoreKolos}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-300 mt-0.5">
                <span className="font-mono-tabular text-amber-400 font-bold">
                  {hud.ridingTrain ? hud.trainSpeedKmh : hud.speedKmh} км/год
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  {hud.onBike ? (
                    <>
                      <Bike className="w-3 h-3 text-emerald-400 shrink-0" />
                      <span className="text-emerald-200 font-semibold">
                        {hud.wheelieActive ? 'ВІЛІ!' : hud.vehicleName || 'Велік'}
                      </span>
                    </>
                  ) : (
                    <>
                      <Train className="w-3 h-3 text-sky-400 shrink-0" />
                      <span>
                        {hud.ridingTrain
                          ? hud.trainRideMode === 'roof'
                            ? `ЗАЦЕП · ${hud.trainName}`
                            : `Салон · ${hud.trainName}`
                          : hud.trainState === 'station'
                          ? `${hud.trainName} · на станції`
                          : hud.trainState === 'stopping'
                          ? `${hud.trainName} · гальмує`
                          : hud.trainName}
                      </span>
                    </>
                  )}
                </span>
                {hud.ambulanceActive && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-300 bg-rose-500/15 border border-rose-400/35 rounded px-1.5 py-0.5">
                    <Ambulance className="w-3 h-3" />
                    Швидка 103 в дорозі
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 rounded-xl gta-panel p-1">
            {HERO_CHARACTERS.map((hero, idx) => {
              const active = idx === activeHeroIndex;
              return (
                <button
                  key={hero.id}
                  type="button"
                  onClick={() => onSelectHero(idx)}
                  title={`${hero.name} (Q — змінити)`}
                  className={`flex items-center gap-1 rounded-lg px-1.5 py-0.5 transition-colors cursor-pointer ${
                    active
                      ? 'bg-amber-500 text-slate-950 font-bold'
                      : 'text-slate-300 hover:bg-white/10'
                  }`}
                >
                  <img
                    src={hero.photoUrl}
                    alt={hero.name}
                    referrerPolicy="no-referrer"
                    className="w-6 h-6 md:w-7 md:h-7 rounded-md object-cover shrink-0"
                  />
                  <span className="hidden sm:inline text-[11px] pr-1 whitespace-nowrap">
                    {hero.name}
                  </span>
                </button>
              );
            })}
          </div>

          {/* GEAR / WEAPON SELECTOR (1-5) ON FOOT */}
          {!hud.inVehicle && !hud.ridingTrain && (
            <div className="flex items-center gap-1 rounded-xl gta-panel p-1">
              {WEAPON_ORDER.map((w, idx) => {
                const active = selectedWeapon === w;
                return (
                  <button
                    key={w}
                    type="button"
                    onClick={() => onSelectWeapon(w)}
                    title={`${WEAPON_NAMES[w]} (${idx + 1})`}
                    className={`px-2 py-1 rounded-lg text-[10px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-sky-500 text-slate-950'
                        : 'text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    <span className="opacity-70 mr-1">{idx + 1}</span>
                    {WEAPON_SHORT_LABELS[w]}
                  </button>
                );
              })}
            </div>
          )}

          {/* TRAIN MODE TOGGLE (SALON / ЗАЦЕП) + CHARGING BADGE */}
          {hud.ridingTrain && (
            <div className="flex items-center gap-2 rounded-xl gta-panel px-2.5 py-1.5">
              <button
                type="button"
                onClick={() => {
                  touchInputRef.current.trainModeToggleQueued = true;
                }}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                  hud.trainRideMode === 'roof'
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-sky-500 text-slate-950'
                }`}
              >
                {hud.trainRideMode === 'roof' ? '[C] В САЛОН' : '[C] ЗАЦЕП'}
              </button>
              {hud.chargingSource === 'train' && (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-300">
                  <Zap className="w-3.5 h-3.5" />
                  Зарядка в електричці
                </span>
              )}
            </div>
          )}

          {/* LIVE UKRAINIAN CAR RADIO BAR WHEN DRIVING A CAR (NOT BIKE) */}
          {hud.inVehicle && !hud.onBike && (
            <div className="flex items-center gap-2 rounded-xl bg-[#0c101a]/92 border border-sky-400/35 px-2.5 py-1.5 shadow-lg">
              <Radio className="w-4 h-4 text-sky-400 shrink-0" />
              <div className="min-w-0 max-w-[140px]">
                <div className="text-[11px] font-bold text-white truncate">
                  {radioStatus.station?.name || 'Українське радіо'}
                </div>
                <div className="text-[10px] text-sky-300 truncate">
                  {radioStatus.loading
                    ? 'Підключення...'
                    : radioStatus.playing
                    ? 'LIVE ЕФІР UA'
                    : radioStatus.error || 'Пауза'}
                </div>
              </div>
              <button
                type="button"
                onClick={onPrevRadio}
                className="p-1 rounded hover:bg-white/10 text-slate-200 cursor-pointer"
                title="Попередня станція"
              >
                <SkipBack className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={onToggleRadio}
                className="p-1 rounded bg-sky-500 text-slate-950 cursor-pointer"
                title="Радіо вкл/викл"
              >
                {radioStatus.playing ? (
                  <Pause className="w-3.5 h-3.5" />
                ) : (
                  <Play className="w-3.5 h-3.5" />
                )}
              </button>
              <button
                type="button"
                onClick={onNextRadio}
                className="p-1 rounded hover:bg-white/10 text-slate-200 cursor-pointer"
                title="Наступна станція"
              >
                <SkipForward className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* TOP RIGHT: 6 Wanted Stars + Controls + Minimap */}
        <div className="pointer-events-auto flex flex-col items-end gap-1.5">
          {/* 6 WANTED STARS + STATIC WI-FI & BATTERY */}
          <div className="flex items-center gap-2 rounded-xl gta-panel px-2.5 py-1">
            <div className="flex items-center gap-0.5">
              {[1, 2, 3, 4, 5, 6].map((starIdx) => {
                const lit = starIdx <= hud.wantedStars;
                return (
                  <Star
                    key={starIdx}
                    className={`w-3.5 h-3.5 ${
                      lit
                        ? 'text-amber-400 fill-amber-400 drop-shadow-[0_0_4px_rgba(251,191,36,0.75)]'
                        : 'text-slate-600'
                    }`}
                  />
                );
              })}
            </div>
            {hud.wantedStars > 0 && (
              <span className="text-[10px] font-bold text-rose-400">
                РОЗШУК
              </span>
            )}
            <span className="w-px h-3.5 bg-white/15" aria-hidden="true" />
            <div
              className="flex items-end gap-0.5 h-3.5"
              title={`Wi-Fi: ${wifiBars}/4${hud.nearRouter ? ' (Домашній роутер)' : ''}`}
            >
              {[1, 2, 3, 4].map((lvl) => (
                <span
                  key={lvl}
                  style={{ height: `${lvl * 25}%` }}
                  className={`w-[3px] rounded-xs ${
                    lvl <= wifiBars
                      ? hud.nearRouter
                        ? 'bg-emerald-400'
                        : 'bg-sky-400'
                      : 'bg-slate-600'
                  }`}
                />
              ))}
            </div>
            <div
              className={`flex items-center gap-0.5 text-[10px] font-mono-tabular font-bold ${
                hud.isCharging
                  ? 'text-emerald-400'
                  : batteryPct <= 20
                  ? 'text-rose-400'
                  : 'text-slate-200'
              }`}
              title={
                hud.isCharging
                  ? hud.chargingSource === 'train'
                    ? `Заряджається в електричці (${batteryPct}%)`
                    : `Заряджається від роутера (${batteryPct}%)`
                  : `Заряд Redmi: ${batteryPct}%`
              }
            >
              {hud.isCharging ? (
                <BatteryCharging className="w-3.5 h-3.5" />
              ) : (
                <Battery className="w-3.5 h-3.5" />
              )}
              <span>{batteryPct}%</span>
            </div>
          </div>

          <div className="flex items-center gap-1 rounded-xl bg-[#0c101a]/88 border border-white/12 p-1">
            <button
              type="button"
              onClick={() => setPhoneOpen((v) => !v)}
              title="Телефон (Радіо, Мапа, Поїзди, Поліція, LAN)"
              className={`flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                phoneOpen
                  ? 'bg-sky-500 text-slate-950'
                  : 'bg-white/8 text-sky-300 hover:bg-white/15'
              }`}
            >
              <Smartphone className="w-4 h-4" />
              <span className="hidden md:inline">Телефон</span>
            </button>
            <button
              type="button"
              onClick={() =>
                onChangeTimeOfDay(
                  timeOfDay === 'sunset'
                    ? 'day'
                    : timeOfDay === 'day'
                    ? 'night'
                    : 'sunset',
                )
              }
              title="Змінити час доби"
              className="p-1.5 rounded-lg hover:bg-white/10 text-amber-300 cursor-pointer"
            >
              {timeOfDay === 'sunset' ? (
                <Sunset className="w-4 h-4" />
              ) : timeOfDay === 'day' ? (
                <Sun className="w-4 h-4" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              title={muted ? 'Увімкнути звук' : 'Вимкнути звук'}
              className="p-1.5 rounded-lg hover:bg-white/10 text-slate-200 cursor-pointer"
            >
              {muted ? (
                <VolumeX className="w-4 h-4 text-rose-400" />
              ) : (
                <Volume2 className="w-4 h-4 text-emerald-400" />
              )}
            </button>
            {!isTouchDevice && (
              <button
                type="button"
                onClick={() => setShowTouchPad((v) => !v)}
                title="Екранний джойстик"
                className={`p-1.5 rounded-lg hover:bg-white/10 cursor-pointer ${
                  showTouchPad ? 'text-amber-400' : 'text-slate-300'
                }`}
              >
                <Gamepad2 className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={toggleFullscreen}
              title="На весь екран"
              className="p-1.5 rounded-lg hover:bg-white/10 text-slate-200 cursor-pointer"
            >
              <Maximize2 className="w-4 h-4" />
            </button>
          </div>

          {/* RADAR MINI-MAP (VILLAGE / 5x5 KM TOGGLE) */}
          <div className="rounded-xl gta-panel-gold p-1.5">
            <div className="flex items-center justify-between gap-1 mb-1">
              <span className="text-[9px] font-bold text-slate-300 px-0.5">
                {mapZoom === 'village' ? 'Село' : '5×5 км'}
              </span>
              <div className="flex items-center gap-0.5 bg-slate-900 rounded p-0.5">
                <button
                  type="button"
                  onClick={() => setMapZoom('village')}
                  className={`px-1.5 py-0.5 rounded text-[9px] font-bold cursor-pointer ${
                    mapZoom === 'village'
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Село
                </button>
                <button
                  type="button"
                  onClick={() => setMapZoom('world')}
                  className={`px-1.5 py-0.5 rounded text-[9px] font-bold cursor-pointer ${
                    mapZoom === 'world'
                      ? 'bg-sky-500 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  5×5 км
                </button>
              </div>
            </div>

            {mapZoom === 'village' ? (
              <svg
                viewBox="0 0 120 120"
                className="w-24 h-24 md:w-28 md:h-28 rounded-lg bg-[#161c2c] block"
              >
                {/* Main N-S, E-W, East Industrial, West, South roads */}
                <rect x={toVillageMap(-5.7)} y={2} width={4.5} height={116} fill="#334155" />
                <rect x={2} y={toVillageMap(10.5)} width={116} height={4.5} fill="#334155" />
                <rect x={toVillageMap(71)} y={8} width={4} height={98} fill="#334155" />
                <rect x={toVillageMap(-60)} y={10} width={3.6} height={86} fill="#334155" />
                <rect x={10} y={toVillageMap(73)} width={100} height={3.8} fill="#334155" />
                {/* Railway */}
                <line
                  x1={0}
                  y1={toVillageMap(-20)}
                  x2={120}
                  y2={toVillageMap(-20)}
                  stroke="#64748b"
                  strokeWidth="2.2"
                  strokeDasharray="3 2"
                />
                {/* Cemetery NW */}
                <rect
                  x={toVillageMap(-127)}
                  y={toVillageMap(-111)}
                  width={17}
                  height={15}
                  rx={2}
                  fill="#203b25"
                  stroke="#4ade80"
                  strokeOpacity={0.55}
                />
                {/* Coca-Cola NE */}
                <rect
                  x={toVillageMap(92)}
                  y={toVillageMap(-80)}
                  width={15}
                  height={12}
                  rx={2}
                  fill="#991b1b"
                />
                {/* Monomakh SE */}
                <rect
                  x={toVillageMap(92)}
                  y={toVillageMap(40)}
                  width={15}
                  height={14}
                  rx={2}
                  fill="#92400e"
                />
                {/* Kopiyochka */}
                <rect
                  x={toVillageMap(-28)}
                  y={toVillageMap(26)}
                  width={6.5}
                  height={5}
                  fill="#eab308"
                />
                {/* Heroes' Home (Charging & Router) */}
                <rect
                  x={toVillageMap(14)}
                  y={toVillageMap(50)}
                  width={7.5}
                  height={6}
                  rx={1}
                  fill="#10b981"
                />
                {/* Wi-Fi / 5G Tower */}
                <circle
                  cx={toVillageMap(58)}
                  cy={toVillageMap(28)}
                  r={3}
                  fill="#38bdf8"
                  stroke="#0ea5e9"
                  strokeWidth={1}
                />
                {/* Cars, Police & Bikes */}
                {hud.cars.map((c, idx) => {
                  if (Math.abs(c.x) > 155 || Math.abs(c.z) > 155) return null;
                  return (
                    <circle
                      key={idx}
                      cx={toVillageMap(c.x)}
                      cy={toVillageMap(c.z)}
                      r={c.kind === 'police' ? 2.2 : c.kind === 'bike' ? 2.0 : 1.7}
                      fill={
                        c.kind === 'police'
                          ? '#38bdf8'
                          : c.kind === 'bike'
                          ? '#34d399'
                          : '#fb7185'
                      }
                    />
                  );
                })}
                {/* Autonomous Heroes */}
                {hud.heroMarkers.map((hm) => {
                  if (hm.isActive || Math.abs(hm.x) > 155 || Math.abs(hm.z) > 155) {
                    return null;
                  }
                  return (
                    <circle
                      key={hm.id}
                      cx={toVillageMap(hm.x)}
                      cy={toVillageMap(hm.z)}
                      r={2.5}
                      fill="#c084fc"
                      stroke="#1e1b4b"
                      strokeWidth={0.8}
                    />
                  );
                })}
                {/* Train */}
                {hud.trainX > -170 &&
                  hud.trainX < 180 &&
                  Math.abs(hud.trainZ - -20) < 35 && (
                    <rect
                      x={toVillageMap(hud.trainX) - 10}
                      y={toVillageMap(hud.trainZ) - 2}
                      width={20}
                      height={4}
                      rx={1}
                      fill="#f59e0b"
                    />
                  )}
                {/* Player */}
                <circle
                  cx={toVillageMap(hud.playerX)}
                  cy={toVillageMap(hud.playerZ)}
                  r={3.2}
                  fill="#ffffff"
                  stroke="#0f172a"
                  strokeWidth={1.1}
                />
              </svg>
            ) : (
              <svg
                viewBox="0 0 120 120"
                className="w-24 h-24 md:w-28 md:h-28 rounded-lg bg-[#121923] block"
              >
                {/* 5x5 km Highways */}
                <line x1={toWorldMap(0)} y1={2} x2={toWorldMap(0)} y2={118} stroke="#334155" strokeWidth="2" />
                <line x1={2} y1={toWorldMap(10.5)} x2={118} y2={toWorldMap(10.5)} stroke="#334155" strokeWidth="2" />
                {/* Full Railway Loop (minX=-1950, maxX=1950, topZ=-20, botZ=1640) */}
                <rect
                  x={toWorldMap(-1950)}
                  y={toWorldMap(-20)}
                  width={toWorldMap(1950) - toWorldMap(-1950)}
                  height={toWorldMap(1640) - toWorldMap(-20)}
                  rx={4.5}
                  fill="none"
                  stroke="#64748b"
                  strokeWidth="2"
                  strokeDasharray="3 2"
                />
                {/* Village center patch */}
                <rect
                  x={toWorldMap(-140)}
                  y={toWorldMap(-120)}
                  width={7.5}
                  height={6.5}
                  rx={1.5}
                  fill="#3f6212"
                  stroke="#84cc16"
                  strokeWidth={0.7}
                />
                {/* Stations */}
                {[
                  [28, -20],
                  [-900, -20],
                  [900, -20],
                  [120, 1640],
                ].map(([sx, sz], i) => (
                  <circle
                    key={i}
                    cx={toWorldMap(sx)}
                    cy={toWorldMap(sz)}
                    r={2.1}
                    fill="#38bdf8"
                  />
                ))}
                {/* Train */}
                <circle
                  cx={toWorldMap(hud.trainX)}
                  cy={toWorldMap(hud.trainZ)}
                  r={3}
                  fill="#f59e0b"
                  stroke="#0f172a"
                  strokeWidth={0.8}
                />
                {/* Autonomous Heroes */}
                {hud.heroMarkers.map((hm) =>
                  hm.isActive ? null : (
                    <circle
                      key={hm.id}
                      cx={toWorldMap(hm.x)}
                      cy={toWorldMap(hm.z)}
                      r={1.9}
                      fill="#c084fc"
                    />
                  ),
                )}
                {/* Player */}
                <circle
                  cx={toWorldMap(hud.playerX)}
                  cy={toWorldMap(hud.playerZ)}
                  r={3}
                  fill="#ffffff"
                  stroke="#0f172a"
                  strokeWidth={1}
                />
              </svg>
            )}

            <div className="mt-1 grid grid-cols-3 gap-0.5 text-[9px]">
              <button
                type="button"
                onClick={() => onTeleport(20, 56, 'Дім героїв')}
                className="px-1 py-0.5 rounded bg-white/8 hover:bg-white/15 text-emerald-300 cursor-pointer"
              >
                Дім
              </button>
              <button
                type="button"
                onClick={() => onTeleport(-12, 32, 'Копієчка')}
                className="px-1 py-0.5 rounded bg-white/8 hover:bg-white/15 text-yellow-300 cursor-pointer"
              >
                Копієчка
              </button>
              <button
                type="button"
                onClick={() => onTeleport(58, 34, 'Вишка Wi-Fi')}
                className="px-1 py-0.5 rounded bg-white/8 hover:bg-white/15 text-sky-300 cursor-pointer"
              >
                Wi-Fi
              </button>
              <button
                type="button"
                onClick={() => onTeleport(82, -64, 'Coca-Cola')}
                className="px-1 py-0.5 rounded bg-white/8 hover:bg-white/15 text-rose-300 cursor-pointer"
              >
                Cola
              </button>
              <button
                type="button"
                onClick={() => onTeleport(26, -13, 'Станція')}
                className="px-1 py-0.5 rounded bg-white/8 hover:bg-white/15 text-amber-300 cursor-pointer"
              >
                Поїзд
              </button>
              <button
                type="button"
                onClick={() => onTeleport(-82, -92, 'Кладбище')}
                className="px-1 py-0.5 rounded bg-white/8 hover:bg-white/15 text-emerald-300 cursor-pointer"
              >
                Кладб.
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* IN-GAME SMARTPHONE ("ТЕЛЕФОН") OVERLAY */}
      {phoneOpen && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/45 p-3 pointer-events-auto">
          <div className="w-full max-w-md rounded-2xl gta-panel-gold overflow-hidden text-slate-100">
            <div className="flex items-center justify-between px-4 py-2.5 bg-slate-900 border-b border-white/10">
              <div className="flex items-center gap-2 min-w-0">
                <Smartphone className="w-4 h-4 text-sky-400 shrink-0" />
                <span className="font-display font-bold text-sm truncate">
                  Redmi Смартфон · 5×5 км
                </span>
              </div>
              <div className="flex items-center gap-2.5 shrink-0">
                <div className="flex items-end gap-0.5 h-3.5" title={`Wi-Fi ${wifiBars}/4`}>
                  {[1, 2, 3, 4].map((lvl) => (
                    <span
                      key={lvl}
                      style={{ height: `${lvl * 25}%` }}
                      className={`w-[3px] rounded-xs ${
                        lvl <= wifiBars
                          ? hud.nearRouter
                            ? 'bg-emerald-400'
                            : 'bg-sky-400'
                          : 'bg-slate-600'
                      }`}
                    />
                  ))}
                </div>
                <span
                  className={`inline-flex items-center gap-0.5 text-[11px] font-mono-tabular font-bold ${
                    hud.isCharging
                      ? 'text-emerald-400'
                      : batteryPct <= 20
                      ? 'text-rose-400'
                      : 'text-slate-200'
                  }`}
                >
                  {hud.isCharging ? (
                    <BatteryCharging className="w-3.5 h-3.5" />
                  ) : (
                    <Battery className="w-3.5 h-3.5" />
                  )}
                  {batteryPct}%
                </span>
                <button
                  type="button"
                  onClick={() => setPhoneOpen(false)}
                  className="p-1 rounded-lg hover:bg-white/10 text-slate-300 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-4 border-b border-white/10 bg-slate-900/60 text-xs">
              {(
                [
                  ['radio', 'Радіо UA', Radio],
                  ['map', 'Місця', MapPin],
                  ['police', 'Поліція', ShieldAlert],
                  ['lan', 'LAN Бета', Wifi],
                ] as const
              ).map(([tabId, label, Icon]) => (
                <button
                  key={tabId}
                  type="button"
                  onClick={() => setPhoneTab(tabId)}
                  className={`flex items-center justify-center gap-1 py-2 font-semibold cursor-pointer ${
                    phoneTab === tabId
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-300 hover:bg-white/5'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            <div className="p-3.5 max-h-[58vh] overflow-y-auto space-y-2.5">
              {phoneTab === 'radio' && (
                <>
                  <div className="rounded-xl bg-slate-900 border border-sky-500/30 p-3 flex items-center justify-between">
                    <div className="min-w-0 pr-2">
                      <div className="text-xs font-bold text-sky-300">
                        {radioStatus.playing
                          ? 'ЗАРАЗ В ЕФІРІ (ЖИВЕ ПІДКЛЮЧЕННЯ)'
                          : radioStatus.loading
                          ? 'ПІДКЛЮЧЕННЯ ДО ПОТОКУ...'
                          : 'ОБЕРІТЬ УКРАЇНСЬКУ ХВИЛЮ'}
                      </div>
                      <div className="font-display font-bold text-sm text-white truncate mt-0.5">
                        {radioStatus.station?.name || 'Хіт FM Україна'}
                      </div>
                      {radioStatus.error && (
                        <div className="text-[11px] text-rose-400 mt-0.5">
                          {radioStatus.error}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={onToggleRadio}
                      className="px-3 py-2 rounded-xl bg-sky-500 text-slate-950 font-bold text-xs shrink-0 cursor-pointer"
                    >
                      {radioStatus.playing ? 'Стоп' : 'Грати'}
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    {radioStatus.stations.map((st, idx) => {
                      const active = radioStatus.station?.id === st.id;
                      return (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => onSelectRadioStation(idx)}
                          className={`w-full flex items-center justify-between rounded-xl px-3 py-2 text-left border cursor-pointer ${
                            active
                              ? 'bg-sky-500/20 border-sky-400 text-white'
                              : 'bg-slate-900/75 border-white/10 text-slate-300 hover:border-white/25'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-bold truncate">{st.name}</div>
                            <div className="text-[10px] text-slate-400 truncate">
                              {st.genre} {st.bitrate ? `· ${st.bitrate} kbps` : ''}
                            </div>
                          </div>
                          <span className="text-[10px] font-bold text-sky-400 ml-2 shrink-0">
                            {active && radioStatus.playing ? 'LIVE' : 'Слухати'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}

              {phoneTab === 'map' && (
                <div className="space-y-3">
                  <div>
                    <div className="text-[11px] font-bold text-slate-400 mb-1.5">
                      Швидкий перехід (Велика Димерка · 5×5 км)
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {[
                        ['Дім героїв (Зарядка)', 20, 56],
                        ['Вишка Wi-Fi / 5G', 58, 34],
                        ['Станція Велика Димерка', 26, -13],
                        ['Магазин «Копієчка»', -12, 32],
                        ['Західна платформа', -900, -13],
                        ['Coca-Cola Схід (ст.)', 900, -13],
                        ['Південна · Мономах (ст.)', 120, 1632],
                        ['Завод Coca-Cola', 82, -64],
                        ['Склади «Мономах»', 82, 58],
                        ['Відділення Поліції 102', -11, 2],
                        ['Кладбище · Меморіал', -82, -92],
                        ['Центр селища', 0, 32],
                      ].map(([title, tx, tz]) => (
                        <button
                          key={String(title)}
                          type="button"
                          onClick={() => {
                            onTeleport(Number(tx), Number(tz), String(title));
                            setPhoneOpen(false);
                          }}
                          className="rounded-xl bg-slate-900 border border-white/12 hover:border-amber-400 p-2 text-left text-[11px] font-semibold cursor-pointer"
                        >
                          {title}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="pt-2 border-t border-white/10">
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-[11px] font-bold text-sky-300 flex items-center gap-1">
                        <Train className="w-3.5 h-3.5" />
                        Поїзди (викликати на станцію)
                      </span>
                      <span className="text-[10px] text-slate-400 truncate max-w-[140px]">
                        {hud.trainName}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          onSummonTrain('random');
                          setPhoneOpen(false);
                        }}
                        className="col-span-2 flex items-center justify-center gap-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs py-2 cursor-pointer"
                      >
                        <Shuffle className="w-3.5 h-3.5" />
                        Викликати рандомний поїзд
                      </button>
                      {(
                        [
                          'elektrychka',
                          'passenger',
                          'freight',
                          'work',
                          'mixed',
                        ] as TrainType[]
                      ).map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => {
                            onSummonTrain(t);
                            setPhoneOpen(false);
                          }}
                          className={`rounded-xl border px-2 py-1.5 text-[11px] font-semibold text-left cursor-pointer ${
                            hud.trainType === t
                              ? 'bg-sky-500/20 border-sky-400 text-sky-100'
                              : 'bg-slate-900 border-white/12 text-slate-200 hover:border-sky-400/60'
                          }`}
                        >
                          {TRAIN_TYPE_NAMES[t]}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {phoneTab === 'police' && (
                <div className="space-y-3">
                  <div className="rounded-xl bg-slate-900 border border-white/10 p-3">
                    <div className="text-xs text-slate-400">Поточний рівень розшуку:</div>
                    <div className="flex items-center gap-1.5 mt-1.5">
                      {[1, 2, 3, 4, 5, 6].map((s) => (
                        <Star
                          key={s}
                          className={`w-5 h-5 ${
                            s <= hud.wantedStars
                              ? 'text-amber-400 fill-amber-400'
                              : 'text-slate-700'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClearWanted();
                      setPhoneOpen(false);
                    }}
                    disabled={hud.wantedStars === 0}
                    className="w-full py-2.5 rounded-xl bg-sky-500 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-bold text-xs cursor-pointer"
                  >
                    Подзвонити 102 · Сплатити штраф і зняти розшук
                  </button>
                </div>
              )}

              {phoneTab === 'lan' && (
                <div className="space-y-2.5">
                  <div className="rounded-xl bg-amber-500/10 border border-amber-400/35 p-2.5 text-[11px] text-amber-200">
                    <strong>Бета-режим (LAN / Онлайн):</strong> експериментальна синхронізація гравців через WebSocket. Може не працювати без активного сервера або спільної Wi-Fi мережі.
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">
                      Адреса сервера (LAN IP або WebSocket):
                    </label>
                    <input
                      type="text"
                      value={lanUrlInput}
                      onChange={(e) => setLanUrlInput(e.target.value)}
                      className="w-full rounded-lg bg-slate-900 border border-white/15 px-2.5 py-1.5 text-xs text-white"
                      placeholder="ws://192.168.1.50:3000/ws"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">
                      Кімната (Room):
                    </label>
                    <input
                      type="text"
                      value={lanRoomInput}
                      onChange={(e) => setLanRoomInput(e.target.value)}
                      className="w-full rounded-lg bg-slate-900 border border-white/15 px-2.5 py-1.5 text-xs text-white"
                    />
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => onConnectLan(lanUrlInput, lanRoomInput)}
                      className="flex-1 py-2 rounded-xl bg-emerald-500 text-slate-950 font-bold text-xs cursor-pointer"
                    >
                      {lanStatus.connecting ? 'Підключення...' : 'Підключитися'}
                    </button>
                    {lanStatus.connected && (
                      <button
                        type="button"
                        onClick={onDisconnectLan}
                        className="px-3 py-2 rounded-xl bg-rose-600 text-white font-bold text-xs cursor-pointer"
                      >
                        Вийти
                      </button>
                    )}
                  </div>
                  {lanStatus.error && (
                    <div className="text-[11px] text-rose-400">{lanStatus.error}</div>
                  )}
                  <div className="text-xs text-slate-300">
                    Статус:{' '}
                    {lanStatus.connected
                      ? `Підключено · Гравців поруч: ${lanStatus.players.length}`
                      : 'Відключено'}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* BOTTOM CONTROLS (ERGONOMIC ANDROID REDMI LANDSCAPE LAYOUT) */}
      <div className="relative z-20 flex items-end justify-between gap-2 pb-0.5">
        {/* LEFT THUMB: Large analog joystick + sprint toggle */}
        <div className="flex items-end gap-2">
          {showTouchPad && (
            <>
              <div
                onPointerDown={handleStickDown}
                onPointerMove={handleStickMove}
                onPointerUp={handleStickUp}
                onPointerCancel={handleStickUp}
                className="pointer-events-auto relative w-32 h-32 rounded-full bg-slate-950/65 border-2 border-white/25 shadow-[0_0_0_2px_rgba(0,0,0,0.55),inset_0_2px_12px_rgba(0,0,0,0.5)] flex items-center justify-center touch-none"
              >
                <span className="absolute top-2 left-1/2 -translate-x-1/2 text-[10px] text-white/45 font-bold pointer-events-none">▲</span>
                <span className="absolute bottom-2 left-1/2 -translate-x-1/2 text-[10px] text-white/45 font-bold pointer-events-none">▼</span>
                <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[10px] text-white/45 font-bold pointer-events-none">◀</span>
                <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] text-white/45 font-bold pointer-events-none">▶</span>
                <div
                  style={{
                    transform: `translate(${stickOffset.x}px, ${stickOffset.y}px)`,
                  }}
                  className="w-14 h-14 rounded-full bg-amber-400/95 border-2 border-white shadow-[0_4px_14px_rgba(0,0,0,0.5)]"
                />
              </div>
              {!activeControlInVehicleOrTrain && (
                <button
                  type="button"
                  onPointerDown={() => {
                    const next = !sprintLocked;
                    setSprintLocked(next);
                    touchInputRef.current.sprint = next;
                  }}
                  className={`pointer-events-auto mb-1 w-14 h-14 rounded-2xl border-2 text-[10px] font-extrabold flex flex-col items-center justify-center gap-0.5 shadow-lg active:scale-95 transition-transform touch-none ${
                    sprintLocked
                      ? 'bg-amber-400 text-slate-950 border-white'
                      : 'bg-slate-950/78 text-slate-100 border-white/25'
                  }`}
                >
                  <Footprints className="w-4 h-4" />
                  <span>БІГ</span>
                </button>
              )}
            </>
          )}
        </div>

        {/* CENTER: Subtitle + contextual action button */}
        <div className="flex-1 flex flex-col items-center gap-1.5 pb-1 min-w-0">
          {subtitle && (
            <div className="max-w-md rounded-xl gta-panel px-3.5 py-1.5 text-center">
              <span className="text-xs font-bold text-amber-400">
                {subtitle.speaker}:{' '}
              </span>
              <span className="text-xs md:text-sm text-slate-100">
                {subtitle.text}
              </span>
            </div>
          )}

          {hud.actionPrompt && (
            <button
              type="button"
              onClick={() => {
                touchInputRef.current.actionQueued = true;
              }}
              className={`pointer-events-auto flex items-center gap-2 rounded-2xl font-display font-extrabold text-xs md:text-sm px-4 py-2.5 border-2 border-white/60 shadow-[0_0_0_1.5px_rgba(0,0,0,0.75),0_8px_20px_rgba(0,0,0,0.5)] cursor-pointer whitespace-nowrap active:scale-95 transition-transform ${
                hud.actionKind === 'car_steal'
                  ? 'bg-rose-500 text-white'
                  : hud.actionKind === 'charge_phone'
                  ? 'bg-emerald-500 text-slate-950'
                  : hud.actionKind === 'train_board' || hud.actionKind === 'train_exit'
                  ? 'bg-sky-500 text-slate-950'
                  : 'bg-amber-400 text-slate-950'
              }`}
            >
              {hud.actionKind === 'car_enter' ||
              hud.actionKind === 'car_exit' ||
              hud.actionKind === 'car_steal' ? (
                <Car className="w-4 h-4" />
              ) : hud.actionKind === 'bike_enter' || hud.actionKind === 'bike_exit' ? (
                <Bike className="w-4 h-4" />
              ) : hud.actionKind === 'train_board' ||
                hud.actionKind === 'train_exit' ? (
                <Train className="w-4 h-4" />
              ) : hud.actionKind === 'charge_phone' ? (
                <Zap className="w-4 h-4" />
              ) : hud.actionKind === 'shop_buy' ? (
                <ShoppingBag className="w-4 h-4" />
              ) : hud.actionKind === 'police_desk' ? (
                <ShieldCheck className="w-4 h-4" />
              ) : hud.actionKind === 'npc_talk' ||
                hud.actionKind === 'hero_talk' ? (
                <MessageCircle className="w-4 h-4" />
              ) : hud.actionKind === 'memorial' ? (
                <Flower2 className="w-4 h-4" />
              ) : (
                <Compass className="w-4 h-4" />
              )}
              <span>{hud.actionPrompt}</span>
            </button>
          )}
        </div>

        {/* RIGHT THUMB: Ergonomic GTA mobile action cluster */}
        <div className="flex items-end justify-end">
          {showTouchPad && (
            hud.inVehicle ? (
              <div className="pointer-events-auto flex items-end gap-2 touch-none">
                {/* Secondary column: Exit + Horn/Bell + Wheelie/Hop */}
                <div className="flex flex-col gap-2">
                  <div className="flex gap-2 justify-end">
                    <button
                      type="button"
                      onPointerDown={() => {
                        touchInputRef.current.hornQueued = true;
                      }}
                      className="w-14 h-14 rounded-full bg-sky-500/90 border-2 border-white/60 text-white shadow-lg flex flex-col items-center justify-center text-[9px] font-extrabold active:scale-95 transition-transform"
                    >
                      {hud.onBike ? <Bell className="w-4 h-4" /> : <Megaphone className="w-4 h-4" />}
                      <span>{hud.onBike ? 'ДЗВІН' : 'ГУДОК'}</span>
                    </button>
                    <button
                      type="button"
                      onPointerDown={() => {
                        touchInputRef.current.actionQueued = true;
                      }}
                      className="w-14 h-14 rounded-full bg-rose-600/92 border-2 border-white/60 text-white shadow-lg flex flex-col items-center justify-center text-[9px] font-extrabold active:scale-95 transition-transform"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>ВИХІД</span>
                    </button>
                  </div>
                  <div className="flex gap-2 justify-end items-end">
                    {hud.onBike ? (
                      <>
                        <button
                          type="button"
                          onPointerDown={() => {
                            touchInputRef.current.jumpQueued = true;
                          }}
                          className="w-14 h-14 rounded-full bg-amber-400/92 border-2 border-white/70 text-slate-950 shadow-lg flex flex-col items-center justify-center text-[9px] font-extrabold active:scale-95"
                        >
                          <ArrowUp className="w-4 h-4" />
                          <span>ХОП</span>
                        </button>
                        <button
                          type="button"
                          onPointerDown={() => {
                            touchInputRef.current.wheelieHeld = true;
                          }}
                          onPointerUp={() => {
                            touchInputRef.current.wheelieHeld = false;
                          }}
                          onPointerCancel={() => {
                            touchInputRef.current.wheelieHeld = false;
                          }}
                          onPointerLeave={() => {
                            touchInputRef.current.wheelieHeld = false;
                          }}
                          className={`w-16 h-16 rounded-full border-2 text-[10px] font-extrabold flex flex-col items-center justify-center shadow-lg active:scale-95 ${
                            hud.wheelieActive
                              ? 'bg-emerald-300 text-slate-950 border-white'
                              : 'bg-emerald-600/92 text-white border-white/65'
                          }`}
                        >
                          <Bike className="w-5 h-5" />
                          <span>ВІЛІ</span>
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onPointerDown={() => {
                          pedalYRef.current = 1;
                          setBrakePressed(true);
                          syncMoveY();
                        }}
                        onPointerUp={() => {
                          pedalYRef.current = 0;
                          setBrakePressed(false);
                          syncMoveY();
                        }}
                        onPointerCancel={() => {
                          pedalYRef.current = 0;
                          setBrakePressed(false);
                          syncMoveY();
                        }}
                        onPointerLeave={() => {
                          pedalYRef.current = 0;
                          setBrakePressed(false);
                          syncMoveY();
                        }}
                        className={`w-16 h-16 rounded-2xl border-2 text-[10px] font-extrabold flex items-center justify-center shadow-lg ${
                          brakePressed
                            ? 'bg-rose-400 text-slate-950 border-white scale-95'
                            : 'bg-rose-600/88 text-white border-white/60'
                        }`}
                      >
                        ТОРМОЗ
                      </button>
                    )}
                  </div>
                </div>

                {/* Big vertical GAS pedal */}
                <button
                  type="button"
                  onPointerDown={() => {
                    pedalYRef.current = -1;
                    setGasPressed(true);
                    syncMoveY();
                  }}
                  onPointerUp={() => {
                    pedalYRef.current = 0;
                    setGasPressed(false);
                    syncMoveY();
                  }}
                  onPointerCancel={() => {
                    pedalYRef.current = 0;
                    setGasPressed(false);
                    syncMoveY();
                  }}
                  onPointerLeave={() => {
                    pedalYRef.current = 0;
                    setGasPressed(false);
                    syncMoveY();
                  }}
                  className={`w-18 h-28 rounded-2xl border-2 text-xs font-extrabold flex flex-col items-center justify-center gap-1 shadow-[0_0_0_1.5px_rgba(0,0,0,0.65),0_8px_20px_rgba(0,0,0,0.5)] ${
                    gasPressed
                      ? 'bg-emerald-300 text-slate-950 border-white scale-95'
                      : 'bg-emerald-500/92 text-slate-950 border-white/75'
                  }`}
                >
                  <ArrowUp className="w-6 h-6" />
                  <span>ГАЗ</span>
                </button>
              </div>
            ) : hud.ridingTrain ? (
              <div className="pointer-events-auto flex items-end gap-2 touch-none">
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    onPointerDown={() => {
                      touchInputRef.current.hornQueued = true;
                    }}
                    className="w-14 h-14 rounded-full bg-sky-500/92 border-2 border-white/60 text-white shadow-lg flex flex-col items-center justify-center text-[9px] font-extrabold active:scale-95"
                  >
                    <Megaphone className="w-4 h-4" />
                    <span>ГУДОК</span>
                  </button>
                  <button
                    type="button"
                    onPointerDown={() => {
                      touchInputRef.current.actionQueued = true;
                    }}
                    className="w-14 h-14 rounded-full bg-rose-600/92 border-2 border-white/60 text-white shadow-lg flex flex-col items-center justify-center text-[9px] font-extrabold active:scale-95"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>ВИХІД</span>
                  </button>
                </div>
                <button
                  type="button"
                  onPointerDown={() => {
                    touchInputRef.current.trainModeToggleQueued = true;
                  }}
                  className={`w-20 h-20 rounded-full border-2 text-xs font-extrabold flex flex-col items-center justify-center gap-0.5 shadow-xl active:scale-95 ${
                    hud.trainRideMode === 'roof'
                      ? 'bg-amber-400 text-slate-950 border-white'
                      : 'bg-sky-500 text-slate-950 border-white'
                  }`}
                >
                  <Train className="w-6 h-6" />
                  <span>{hud.trainRideMode === 'roof' ? 'САЛОН' : 'ЗАЦЕП'}</span>
                </button>
              </div>
            ) : (
              /* ON-FOOT ergonomic GTA arc */
              <div className="pointer-events-auto flex items-end gap-2 touch-none">
                <div className="flex flex-col gap-2 items-end">
                  <button
                    type="button"
                    onPointerDown={() => setPhoneOpen((v) => !v)}
                    className="w-13 h-13 rounded-full bg-indigo-600/92 border-2 border-white/55 text-white shadow-lg flex flex-col items-center justify-center text-[9px] font-extrabold active:scale-95"
                  >
                    <Smartphone className="w-4 h-4" />
                    <span>ТЕЛ</span>
                  </button>
                  <button
                    type="button"
                    onPointerDown={() => {
                      touchInputRef.current.actionQueued = true;
                    }}
                    className={`w-16 h-16 rounded-full border-2 shadow-lg flex flex-col items-center justify-center text-[10px] font-extrabold active:scale-95 ${
                      hud.actionKind === 'car_steal'
                        ? 'bg-rose-500 text-white border-white'
                        : hud.actionPrompt
                        ? 'bg-amber-400 text-slate-950 border-white'
                        : 'bg-sky-600/88 text-white border-white/55'
                    }`}
                  >
                    {hud.actionKind === 'car_enter' || hud.actionKind === 'car_steal' ? (
                      <Car className="w-5 h-5" />
                    ) : hud.actionKind === 'bike_enter' ? (
                      <Bike className="w-5 h-5" />
                    ) : hud.actionKind === 'train_board' ? (
                      <Train className="w-5 h-5" />
                    ) : (
                      <Compass className="w-5 h-5" />
                    )}
                    <span>{hud.actionKind === 'car_steal' ? 'КРАСТИ' : 'ДІЯ'}</span>
                  </button>
                </div>

                <div className="flex flex-col gap-2 items-center">
                  <button
                    type="button"
                    onPointerDown={() => {
                      touchInputRef.current.jumpQueued = true;
                    }}
                    className="w-15 h-15 rounded-full bg-emerald-500/92 border-2 border-white/65 text-slate-950 shadow-lg flex flex-col items-center justify-center text-[10px] font-extrabold active:scale-95"
                  >
                    <ArrowUp className="w-5 h-5" />
                    <span>СТРИБ</span>
                  </button>
                  <button
                    type="button"
                    onPointerDown={() => {
                      touchInputRef.current.attackQueued = true;
                    }}
                    className="w-18 h-18 rounded-full bg-rose-500/94 border-2 border-white/75 text-white shadow-[0_0_0_2px_rgba(0,0,0,0.6),0_8px_22px_rgba(0,0,0,0.55)] flex flex-col items-center justify-center text-[11px] font-extrabold active:scale-90 transition-transform"
                  >
                    <Swords className="w-6 h-6" />
                    <span>УДАР</span>
                  </button>
                </div>
              </div>
            )
          )}
        </div>
      </div>
    </div>
  );
};
