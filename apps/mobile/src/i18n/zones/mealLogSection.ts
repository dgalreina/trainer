import { zone } from '../zone';

/** Textos de `components/meal-log-section.tsx`. */
export const mealLogSection = zone(
  {
    hideTheDayS: 'Ocultar el detalle del día',
    seeTheDayS: 'Ver el detalle del día',
    proteinGCarbsG: (a: string | number, b: string | number, c: string | number) => `Proteínas ${a} g · Hidratos ${b} g · Grasas ${c} g`,
    targetKcal: (a: string | number, b: string | number) => `Objetivo: ${a} kcal ·  ${b}`,
    left: (a: string | number) => `te quedan ${a}`,
    over: (a: string | number) => `te pasas ${a}`,
    kcalBasal: (a: string | number, b: string | number, c: string | number, d: string | number, e: string | number, f: string | number) => `${a}: ${b} kcal (basal ${c} ${d} ${e} ${f})`,
    digestion: (a: string | number) => ` + digestión ${a}`,
    inTheBodyAt: (a: string | number, b: string | number, c: string | number, d: string | number) => `En el cuerpo a las 24:00: ${a} kcal (hoy ${b} y ${c} de lo que traías; empezaste el día con ${d} y una parte se va olvidando)`,
    completeYourProfileAnd: 'Completa tu ficha (y registra tu peso) para ver el gasto y el balance del día.',
    spentProjected: 'Gasto previsto',
    spentEstimated: 'Gasto estimado',
    plusWorkouts: (a: string | number) => ` + entrenos ${a}`,
    plusActivity: (a: string | number) => ` + actividad ${a}`,
  },
  {
    hideTheDayS: 'Hide the day\'s detail',
    seeTheDayS: 'See the day\'s detail',
    proteinGCarbsG: (a: string | number, b: string | number, c: string | number) => `Protein ${a} g · Carbs ${b} g · Fat ${c} g`,
    targetKcal: (a: string | number, b: string | number) => `Target: ${a} kcal · ${b}`,
    left: (a: string | number) => `${a} left`,
    over: (a: string | number) => `${a} over`,
    kcalBasal: (a: string | number, b: string | number, c: string | number, d: string | number, e: string | number, f: string | number) => `${a}: ${b} kcal (basal ${c} ${d} ${e} ${f})`,
    digestion: (a: string | number) => ` + digestion ${a}`,
    inTheBodyAt: (a: string | number, b: string | number, c: string | number, d: string | number) => `In the body at 24:00: ${a} kcal (today ${b} and ${c} from what you carried over; you started the day with ${d} and part of it fades away)`,
    completeYourProfileAnd: 'Complete your profile (and log your weight) to see the day\'s expenditure and balance.',
    spentProjected: 'Projected expenditure',
    spentEstimated: 'Estimated expenditure',
    plusWorkouts: (a: string | number) => ` + workouts ${a}`,
    plusActivity: (a: string | number) => ` + activity ${a}`,
  },
);
