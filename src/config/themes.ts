import photoManifest from 'virtual:photos-manifest';

export type ThemeId = 'obsidian-gold' | 'frost-aurora';

export type SceneMode = 'FORMED' | 'CHAOS';

export interface ThemeConfig {
  id: ThemeId;
  name: string;
  subtitle: string;
  swatch: [string, string];
  accent: string;
  accentSoft: string;
  background: string;
  fogColor: string;
  foliage: {
    inner: string;
    outer: string;
    tip: string;
  };
  ribbon: {
    primary: string;
    secondary: string;
  };
  ornaments: string[];
  lights: string[];
  star: {
    color: string;
    emissive: string;
    halo: string;
  };
  snow: string;
  photoBorders: string[];
  baseGlow: string;
  ambientLight: {
    color: string;
    intensity: number;
  };
  keyLights: {
    warm: string;
    fill: string;
    rim: string;
  };
}

export const THEMES: Record<ThemeId, ThemeConfig> = {
  'obsidian-gold': {
    id: 'obsidian-gold',
    name: '流金暗夜',
    subtitle: 'Obsidian & Champagne Gold',
    swatch: ['#0f3d2e', '#f5d07a'],
    accent: '#f5d07a',
    accentSoft: 'rgba(245, 208, 122, 0.16)',
    background: '#050810',
    fogColor: '#050810',
    foliage: {
      inner: '#042419',
      outer: '#0d5238',
      tip: '#f5d07a',
    },
    ribbon: {
      primary: '#ffe29a',
      secondary: '#e6a84e',
    },
    ornaments: ['#f5d07a', '#e8b4a0', '#fff5e1', '#b8860b', '#c93838'],
    lights: ['#ffe599', '#ffd166', '#fff8dc', '#ff9f68'],
    star: {
      color: '#ffe599',
      emissive: '#ffbf3f',
      halo: '#ffd573',
    },
    snow: '#fff3d6',
    photoBorders: ['#fdf8ee', '#f6ecd9', '#f3e7d3', '#fbf6ec'],
    baseGlow: '#d9a441',
    ambientLight: {
      color: '#1b2d2a',
      intensity: 0.75,
    },
    keyLights: {
      warm: '#ffd68a',
      fill: '#7aa6ff',
      rim: '#ffbe6b',
    },
  },
  'frost-aurora': {
    id: 'frost-aurora',
    name: '冰雪童话',
    subtitle: 'Glacier Frost & Aurora',
    swatch: ['#38bdf8', '#e0f2fe'],
    accent: '#7dd3fc',
    accentSoft: 'rgba(125, 211, 252, 0.16)',
    background: '#040a17',
    fogColor: '#040a17',
    foliage: {
      inner: '#08203e',
      outer: '#1e6091',
      tip: '#e0f2fe',
    },
    ribbon: {
      primary: '#bae6fd',
      secondary: '#67e8f9',
    },
    ornaments: ['#e0f2fe', '#7dd3fc', '#c4b5fd', '#94a3b8', '#f8fafc'],
    lights: ['#bae6fd', '#67e8f9', '#e0e7ff', '#ffffff'],
    star: {
      color: '#e0f2fe',
      emissive: '#7dd3fc',
      halo: '#93c5fd',
    },
    snow: '#e6f4ff',
    photoBorders: ['#f0f7ff', '#e8f1fa', '#f6f8fc', '#e2eff8'],
    baseGlow: '#38bdf8',
    ambientLight: {
      color: '#183354',
      intensity: 0.85,
    },
    keyLights: {
      warm: '#bae6fd',
      fill: '#a5b4fc',
      rim: '#67e8f9',
    },
  },
};

export const THEME_LIST: ThemeConfig[] = [
  THEMES['obsidian-gold'],
  THEMES['frost-aurora'],
];

export const TREE_CONFIG = {
  height: 21,
  radius: 8.6,
  ribbonParticles: 2400,
  ornamentCount: 150,
  lightCount: 260,
  snowCount: 2000,
  maxSnowCount: 3000,
};

export interface PhotoItem {
  id: number;
  src: string;
  label: string;
}

// Automatically scanned from public/photos/ via Vite virtual module
export const PHOTO_ITEMS: PhotoItem[] = photoManifest;
