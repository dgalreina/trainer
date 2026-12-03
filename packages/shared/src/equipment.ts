/**
 * El material que puede pedir un ejercicio. Cada ejercicio del catálogo base lista lo MÍNIMO que hace falta (vacío = solo
 * el cuerpo); así a quien entrena en casa el entrenador solo le propone lo que puede hacer.
 */
export const EQUIPMENT = [
  "barra",
  "trap_bar",
  "mancuernas",
  "kettlebell",
  "banco",
  "banco_scott",
  "rack",
  "barra_dominadas",
  "paralelas",
  "gomas",
  "polea",
  "maquina",
  "maquina_smith",
  "rueda_abdominal",
  "comba",
  "cajon",
  "balon_medicinal",
  "cuerdas_batida",
  "trineo",
  "cinta",
  "bicicleta",
  "remo_cardio",
] as const;
export type Equipment = (typeof EQUIPMENT)[number];

export const EQUIPMENT_LABELS: Record<Equipment, string> = {
  barra: "Barra con discos",
  trap_bar: "Trap bar",
  mancuernas: "Mancuernas",
  kettlebell: "Kettlebell",
  banco: "Banco",
  banco_scott: "Banco Scott",
  rack: "Soportes o jaula",
  barra_dominadas: "Barra de dominadas",
  paralelas: "Paralelas",
  gomas: "Gomas",
  polea: "Polea",
  maquina: "Máquinas",
  maquina_smith: "Máquina Smith",
  rueda_abdominal: "Rueda abdominal",
  comba: "Comba",
  cajon: "Cajón",
  balon_medicinal: "Balón medicinal",
  cuerdas_batida: "Battle ropes",
  trineo: "Trineo",
  cinta: "Cinta de correr",
  bicicleta: "Bicicleta estática",
  remo_cardio: "Remo de cardio",
};

/** El material que tiene sentido ofrecer a quien entrena en casa (sin máquinas de gimnasio). */
export const HOME_EQUIPMENT: Equipment[] = [
  "mancuernas",
  "barra",
  "banco",
  "rack",
  "gomas",
  "kettlebell",
  "barra_dominadas",
  "paralelas",
  "rueda_abdominal",
  "comba",
  "cajon",
  "bicicleta",
  "cinta",
  "remo_cardio",
];

/**
 * Con qué material cuenta alguien según dónde entrena: `null` = en el gimnasio o sin decirlo (vale todo). En casa sin
 * material, nada. En casa con material, lo que haya dicho (`null` en `equipment` = aún no se sabe).
 */
export function availableEquipment(profile: {
  trainingPlace: "gimnasio" | "casa_material" | "casa_sin_material" | null;
  equipment: Equipment[] | null;
}): Equipment[] | null {
  if (profile.trainingPlace === "casa_sin_material") return [];
  if (profile.trainingPlace === "casa_material") return profile.equipment ?? [];
  return null;
}

/** Si un ejercicio se puede hacer con ese material. Un ejercicio sin etiquetar (`null`) no se puede asegurar. */
export function canDoWith(required: readonly string[] | null, available: Equipment[] | null): boolean {
  if (available === null) return true;
  return required !== null && required.every((item) => (available as string[]).includes(item));
}
