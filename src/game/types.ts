export type TimeOfDay = 'sunset' | 'day' | 'night';

export type SurfaceType = 'asphalt' | 'sidewalk' | 'grass' | 'gravel';

export type TrainType = 'elektrychka' | 'passenger' | 'freight' | 'work' | 'mixed';

export const TRAIN_TYPE_NAMES: Record<TrainType, string> = {
  elektrychka: 'Електричка ЕР9М',
  passenger: 'Пасажирський експрес',
  freight: 'Грузовий поїзд',
  work: 'Роботній (ремонтний)',
  mixed: 'Вагонний змішаний',
};

export interface HeroCharacterDef {
  id: string;
  name: string;
  role: string;
  photoUrl: string;
  hairStyle: 'bangs_dark' | 'short_dark' | 'curly_pigtails' | 'short_brown';
  hairColor: string;
  skinColor: string;
  topColor: string;
  topAccentColor: string;
  pantsColor: string;
  shoeColor: string;
  greeting: string;
  voicePitch: number;
  voiceRate: number;
}

export const HERO_CHARACTERS: HeroCharacterDef[] = [
  {
    id: 'dima',
    name: 'Діма',
    role: 'Головний герой · Велика Димерка',
    photoUrl: '/assets/aistudio/media_00472f2889f2012552bba8767a6cb413_00472f28.jpg',
    hairStyle: 'bangs_dark',
    hairColor: '#2d211b',
    skinColor: '#e8bfa7',
    topColor: '#9ca39e',
    topAccentColor: '#1f2937',
    pantsColor: '#263142',
    shoeColor: '#e5e7eb',
    greeting: 'Діма на зв’язку! Погнали гуляти по Великій Димерці.',
    voicePitch: 1.06,
    voiceRate: 1.02,
  },
  {
    id: 'artem',
    name: 'Артем',
    role: 'Головний герой · Станція',
    photoUrl: '/assets/aistudio/media_e5f393180424ed95f9e0c64fdee324b5_e5f39318.jpg',
    hairStyle: 'short_dark',
    hairColor: '#36271f',
    skinColor: '#e5b8a4',
    topColor: '#d92638',
    topAccentColor: '#991b1b',
    pantsColor: '#1f2937',
    shoeColor: '#f3f4f6',
    greeting: 'Привіт! Я Артем. Сідаємо на електричку чи покатаємося по всій карті 5×5 км?',
    voicePitch: 0.98,
    voiceRate: 1.0,
  },
  {
    id: 'karina',
    name: 'Каріна',
    role: 'Головна героїня · Центр',
    photoUrl: '/assets/aistudio/step_266_media_0_45c9d669.jpg',
    hairStyle: 'curly_pigtails',
    hairColor: '#d9b46c',
    skinColor: '#f0c7b8',
    topColor: '#f3c6cf',
    topAccentColor: '#231f20',
    pantsColor: '#2b2438',
    shoeColor: '#ffffff',
    greeting: 'Привіт усім! Я Каріна. Заглянемо в Копієчку чи додому зарядити телефон!',
    voicePitch: 1.32,
    voiceRate: 1.04,
  },
  {
    id: 'marko',
    name: 'Марко',
    role: 'Головний герой · Промислова',
    photoUrl: '/assets/aistudio/step_504_media_0_4811bc2e.jpg',
    hairStyle: 'short_brown',
    hairColor: '#5c4636',
    skinColor: '#ebc2ad',
    topColor: '#1b263b',
    topAccentColor: '#157f73',
    pantsColor: '#2c3645',
    shoeColor: '#d1d5db',
    greeting: 'Здоров! Я Марко. Можемо поїхати до вишки Wi-Fi, Coca-Cola або на склади Мономах.',
    voicePitch: 1.14,
    voiceRate: 1.05,
  },
];

export const MEMORIAL_PHOTO_URL =
  '/assets/aistudio/Image_December_26__2026_at_5_25_PM_1ad1105c.jpg';

export interface AABBCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  maxY?: number;
}

export interface SubtitleState {
  speaker: string;
  text: string;
  id: number;
}

export interface RadioStation {
  id: string;
  name: string;
  genre: string;
  url: string;
  bitrate?: number;
}

export interface RemotePlayerState {
  id: string;
  name: string;
  heroIndex: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  inVehicle: boolean;
}

export interface HeroMapMarker {
  id: string;
  name: string;
  x: number;
  z: number;
  isActive: boolean;
}

export type WeaponKind = 'fists' | 'club' | 'bat' | 'blade' | 'pistol';

export const WEAPON_NAMES: Record<WeaponKind, string> = {
  fists: 'Кулаки',
  club: 'Футбольна ключка',
  bat: 'Бейсбольна бита',
  blade: 'Макет-ніж',
  pistol: 'Іграшковий бластер',
};

export interface HudSnapshot {
  district: string;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  speedKmh: number;
  inVehicle: boolean;
  onBike: boolean;
  wheelieActive: boolean;
  vehicleName: string | null;
  ridingTrain: boolean;
  trainRideMode: 'inside' | 'roof';
  trainX: number;
  trainZ: number;
  trainType: TrainType;
  trainName: string;
  trainSpeedKmh: number;
  trainState: 'cruising' | 'stopping' | 'station' | 'departing';
  actionPrompt: string | null;
  actionKind:
    | 'car_enter'
    | 'car_steal'
    | 'car_exit'
    | 'bike_enter'
    | 'bike_exit'
    | 'train_board'
    | 'train_exit'
    | 'npc_talk'
    | 'hero_talk'
    | 'cat_pet'
    | 'charge_phone'
    | 'shop_buy'
    | 'police_desk'
    | 'memorial'
    | null;
  flowersPlaced: boolean;
  wantedStars: number;
  wantedCooldown: number;
  bustedNotice: string | null;
  batteryLevel: number;
  isCharging: boolean;
  chargingSource: 'router' | 'train' | null;
  wifiBars: number;
  nearRouter: boolean;
  inStrangerHouse: boolean;
  scoreKolos: number;
  cash: number;
  playerHp: number;
  weapon: WeaponKind;
  stuntBonusText: string | null;
  policeCallAlert: number | null;
  ambulanceActive: boolean;
  heroMarkers: HeroMapMarker[];
  cars: { x: number; z: number; kind: 'civilian' | 'police' | 'truck' | 'bike' }[];
}

export interface TouchInputState {
  moveX: number;
  moveY: number;
  lookDeltaX: number;
  lookDeltaY: number;
  sprint: boolean;
  jumpQueued: boolean;
  actionQueued: boolean;
  hornQueued: boolean;
  attackQueued: boolean;
  trainModeToggleQueued: boolean;
  wheelieHeld: boolean;
}
