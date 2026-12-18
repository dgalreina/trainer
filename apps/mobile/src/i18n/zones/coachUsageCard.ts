import { zone } from '../zone';

/** Textos de `components/coach-usage-card.tsx`. */
export const coachUsageCard = zone(
  {
    mostlySonnetUse: 'Uso mayoritario de Sonnet.',
    aMixOfSonnet: 'Mezcla de Sonnet y Haiku: te acercas al límite del mes.',
    youReRunningOut: 'Estás acabando los tokens: uso mayoritario de Haiku.',
    aiUsage: 'Uso de la IA',
    plan: (a: string | number) => `Plan: ${a}`,
    ofTokensIn: (a: string | number, b: string | number, c: string | number) => `${a} de ${b} tokens en ${c}`,
    inputOutput: (a: string | number, b: string | number, c: string | number, d: string | number) => `${a} ${b} · entrada ${c} · salida  ${d}`,
    youVeReachedThe: 'Has llegado al límite: el entrenador vuelve el día 1.',
    ofVoiceCharacters: (a: string | number, b: string | number) => `${a} de ${b} caracteres de voz`,
    usedUpUntilThe: 'Agotados: hasta el día 1 se lee con la voz del móvil.',
    whenUsedUpIt: 'Al agotarlos se lee con la voz del móvil.',
    yourPlanDoesnT: 'Tu plan no incluye el entrenador de IA.',
    planFree: 'Gratis',
    planTrial: 'Prueba',
  },
  {
    mostlySonnetUse: 'Mostly Sonnet use.',
    aMixOfSonnet: 'A mix of Sonnet and Haiku: you\'re nearing this month\'s limit.',
    youReRunningOut: 'You\'re running out of tokens: mostly Haiku use.',
    aiUsage: 'AI usage',
    plan: (a: string | number) => `Plan: ${a}`,
    ofTokensIn: (a: string | number, b: string | number, c: string | number) => `${a} of ${b} tokens in ${c}`,
    inputOutput: (a: string | number, b: string | number, c: string | number, d: string | number) => `${a} ${b} · input ${c} · output ${d}`,
    youVeReachedThe: 'You\'ve reached the limit: your coach is back on the 1st.',
    ofVoiceCharacters: (a: string | number, b: string | number) => `${a} of ${b} voice characters`,
    usedUpUntilThe: 'Used up: until the 1st it reads with your phone\'s voice.',
    whenUsedUpIt: 'When used up, it reads with your phone\'s voice.',
    yourPlanDoesnT: 'Your plan doesn\'t include the AI coach.',
    planFree: 'Free',
    planTrial: 'Trial',
  },
);
