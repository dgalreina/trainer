import { zone } from '../zone';

/** Textos de `components/balance-bar.tsx`. */
export const balanceBar = zone(
  {
    deficit: 'Déficit',
    surplus: 'Superávit',
    highPaceMostlyFat: ' · ritmo alto: sobre todo grasa',
    highPaceYouMay: ' · ritmo alto: puedes perder músculo',
    paceKilosPerWeek: (a: string | number, b: string | number) => `Ritmo${a}: ${b} kilos por semana`,
    noChangeInWeight: 'Sin cambio de peso a este ritmo',
    kgPerWeekAt: (a: string | number) => `≈ ${a} kg por semana a este ritmo`,
    maintenance: 'Mantenimiento',
    projected: ' previsto',
  },
  {
    deficit: 'Deficit',
    surplus: 'Surplus',
    highPaceMostlyFat: ' · high pace: mostly fat',
    highPaceYouMay: ' · high pace: you may lose muscle',
    paceKilosPerWeek: (a: string | number, b: string | number) => `Pace${a}: ${b} kilos per week`,
    noChangeInWeight: 'No change in weight at this pace',
    kgPerWeekAt: (a: string | number) => `≈ ${a} kg per week at this pace`,
    maintenance: 'Maintenance',
    projected: ' projected',
  },
);
