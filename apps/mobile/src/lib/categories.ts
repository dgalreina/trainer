import type { ExerciseCategory } from '@trainer/shared';
import { tr } from '@/i18n';

export const CATEGORY_LABELS: Record<ExerciseCategory, string> = {
  get pecho() {
    return tr().categories.chest;
  },
  get espalda() {
    return tr().categories.back;
  },
  get hombros() {
    return tr().categories.shoulders;
  },
  get biceps() {
    return tr().categories.biceps;
  },
  get triceps() {
    return tr().categories.triceps;
  },
  get piernas() {
    return tr().categories.legs;
  },
  get core() {
    return tr().categories.core;
  },
  get antebrazo() {
    return tr().categories.forearm;
  },
  get funcional() {
    return tr().categories.functional;
  },
  get olimpicos() {
    return tr().categories.olympic;
  },
  get otros() {
    return tr().categories.other;
  },
};

export const CATEGORIES = Object.keys(CATEGORY_LABELS) as ExerciseCategory[];
