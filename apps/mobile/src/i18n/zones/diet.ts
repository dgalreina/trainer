import { zone } from '../zone';

/** Textos de `screens/diet.tsx`. */
export const diet = zone(
  {
    myDiets: 'Mis dietas',
    templates: 'Plantillas',
    exampleDietTemplatesTo: 'Pronto habrá plantillas de dieta de ejemplo para empezar.',
    newDiet: 'Nueva dieta',
    youDonTHave: 'Todavía no tienes ninguna dieta. Crea la primera y añádele las comidas del día con sus alimentos; el código te calcula las calorías y los macros.',
    sharedWithYourFriends: 'Compartida con tus amigos',
    useAsCurrentDiet: (a: string | number) => `Usar ${a} como dieta actual`,
    foodCatalogue: 'Catálogo de alimentos',
    meal: 'comida',
    meals: 'comidas',
  },
  {
    myDiets: 'My diets',
    templates: 'Templates',
    exampleDietTemplatesTo: 'Example diet templates to get started are coming soon.',
    newDiet: 'New diet',
    youDonTHave: 'You don\'t have any diet yet. Create the first one and add the day\'s meals with their foods; the code works out the calories and macros for you.',
    sharedWithYourFriends: 'Shared with your friends',
    useAsCurrentDiet: (a: string | number) => `Use ${a} as current diet`,
    foodCatalogue: 'Food catalogue',
    meal: 'meal',
    meals: 'meals',
  },
);
