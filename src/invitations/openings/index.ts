// Opening scenes: one per layout, loaded only for the design being shown. A layout without an entry shows the still card text (Stage.tsx).
import type { ComponentType } from 'react';
import type { Card } from '../../../shared/occasions/card';
import type { InvitationStyle } from '../../../shared/invitation-style';
import type { LayoutKey } from '../layouts';
import type { Scheme } from '../parts';

// "Maria & Juan" -> "M&J", "Mia" -> "M"; '' when there are no names (the seal then shows an ornament).
export const monogram = (headline: string) =>
  headline.split('&').map((s) => Array.from(s.trim())[0] ?? '').filter(Boolean).join('&').toUpperCase();

export type ScenePhase = 'closed' | 'opening';
// greeting: a personal guest link's name, shown as "Dear <name>,"
export type SceneProps = { card: Card; scheme: Scheme; style: InvitationStyle; cover?: string; initials: string; age?: number; greeting?: string; phase: ScenePhase };
// ms: the scene's opening length (the stage clamps it to 2200 on tap, 1800 on auto)
export type SceneModule = { default: ComponentType<SceneProps>; ms: number };

export const SCENES: Partial<Record<LayoutKey, () => Promise<SceneModule>>> = {
  classic: () => import('./classic'),
  filipiniana: () => import('./filipiniana'),
  starlight: () => import('./starlight'),
  noel: () => import('./noel'),
  garden: () => import('./garden'),
  modern: () => import('./modern'),
  portrait: () => import('./portrait'),
  editorial: () => import('./editorial'),
  minimal: () => import('./minimal'),
  monogram: () => import('./monogram'),
  artdeco: () => import('./artdeco'),
  blush: () => import('./blush'),
  confetti: () => import('./confetti'),
  pastel: () => import('./pastel'),
  golden: () => import('./golden'),
  newyear: () => import('./newyear'),
  launch: () => import('./launch'),
  spotlight: () => import('./spotlight'),
  flashsale: () => import('./flashsale'),
  menudrop: () => import('./menudrop'),
  bookslot: () => import('./bookslot'),
  reveal: () => import('./reveal'),
};
