import type { FoodCategory } from '@trainer/shared';
import { tr } from '@/i18n';

export const FOOD_CATEGORY_LABELS: Record<FoodCategory, string> = {
  get carne() {
    return tr().foodLabels.meat;
  },
  get pescado() {
    return tr().foodLabels.fish;
  },
  get huevos() {
    return tr().foodLabels.eggs;
  },
  get lacteos() {
    return tr().foodLabels.dairy;
  },
  get cereales() {
    return tr().foodLabels.cereals;
  },
  get legumbres() {
    return tr().foodLabels.legumes;
  },
  get verduras() {
    return tr().foodLabels.vegetables;
  },
  get frutas() {
    return tr().foodLabels.fruit;
  },
  get frutos_secos() {
    return tr().foodLabels.nuts;
  },
  get grasas() {
    return tr().foodLabels.fats;
  },
  get dulces() {
    return tr().foodLabels.sweets;
  },
  get bebidas() {
    return tr().foodLabels.drinks;
  },
  get suplementos() {
    return tr().foodLabels.supplements;
  },
  get otros() {
    return tr().foodLabels.other;
  },
};

export const FOOD_CATEGORY_LIST = Object.keys(FOOD_CATEGORY_LABELS) as FoodCategory[];
