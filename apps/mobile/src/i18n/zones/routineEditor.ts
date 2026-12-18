import { zone } from '../zone';

/** Textos de `screens/routine-editor.tsx`. */
export const routineEditor = zone(
  {
    couldnTSave: 'No se ha podido guardar',
    deleteRoutine: 'Borrar rutina',
    willBeDeletedFrom: (a: string | number) => `Se borrará ${a} de este entrenamiento. Los entrenos ya registrados no se tocan.`,
    delete: 'Borrar',
    couldnTDeleteIt: 'No se ha podido borrar',
    routine: 'Rutina',
    thisRoutineWasnT: 'No se ha encontrado esta rutina.',
    editRoutine: 'Editar rutina',
  },
  {
    couldnTSave: 'Couldn\'t save',
    deleteRoutine: 'Delete routine',
    willBeDeletedFrom: (a: string | number) => `${a} will be deleted from this training plan. Workouts already logged aren't touched.`,
    delete: 'Delete',
    couldnTDeleteIt: 'Couldn\'t delete it',
    routine: 'Routine',
    thisRoutineWasnT: 'This routine wasn\'t found.',
    editRoutine: 'Edit routine',
  },
);
