import { exerciseNameKey } from '@trainer/shared';

/** La ficha de un ejercicio: para qué sirve, cómo se hace y los fallos más habituales. */
export type ExerciseGuide = { purpose: string[]; steps: string[]; avoid: string[] };

/**
 * Por nombre del catálogo base. **No se escribe de memoria:** cada dato sale de una fuente, que
 * se anota encima.
 */
const GUIDES: Record<string, ExerciseGuide> = {
  // Músculos, codos, muñecas, impulso y recorrido: https://www.strengthlog.com/dumbbell-curl/
  // Palmas arriba frente a de lado (más bíceps al subir; 10 culturistas, en polea): https://pmc.ncbi.nlm.nih.gov/articles/PMC10054060/
  // Funciones del bíceps (doblar el codo y girar el antebrazo): https://www.ncbi.nlm.nih.gov/books/NBK519538
  // Empezar con las manos de lado y acabar con las palmas arriba: https://peerj.com/articles/5165.pdf
  // Las dos últimas solo se vieron en el resumen del buscador (no se abrió la página).
  'curl de biceps con mancuernas': {
    purpose: ['Bíceps y braquial, el músculo de debajo.', 'Acabar con las palmas arriba hace trabajar más al bíceps.'],
    steps: ['Brazos estirados, palmas a los muslos.', 'Sube girando las palmas hacia los hombros, codos pegados.', 'Baja despacio hasta estirar.'],
    avoid: ['Coger impulso o balancearte.', 'Separar los codos o doblar las muñecas.', 'Tanto peso que te quedes a medias.'],
  },
  // Músculos, rodillas en la línea de los pies, profundidad, talones, lumbar y rebote: https://www.strengthlog.com/squat/
  // Anchura de los pies a gusto, apretar el abdomen y cadera que sube antes: https://strongerbyscience.com/how-to-squat/
  // No se pone «que las rodillas no pasen de la punta del pie»: https://pubmed.ncbi.nlm.nih.gov/14636100/
  'sentadilla con barra': {
    purpose: ['Cuádriceps, glúteos y aductores.', 'La zona lumbar trabaja para mantener la espalda firme.'],
    steps: [
      'Barra arriba en la espalda y pies a una anchura cómoda.',
      'Coge aire, aprieta el abdomen y baja con las rodillas hacia donde apuntan los pies.',
      'Baja hasta que los muslos queden al menos paralelos al suelo y sube.',
    ],
    avoid: ['Levantar los talones o juntar las rodillas.', 'Redondear la zona lumbar o rebotar abajo.', 'Subir la cadera antes que el pecho.'],
  },
  // Músculos (pecho alto, tríceps, deltoides delantero), agarre, descenso controlado y fallos (banco demasiado vertical,
  // codos muy abiertos o muy pegados, bajar rápido, arquear la lumbar, bloquear los codos): https://www.nasm.org/resource-center/exercise-library/incline-barbell-bench-press
  // Banco de 30 a 45° y agarre algo más ancho que los hombros; rebotar la barra (solo en el resumen del buscador, no se abrió): https://www.garagegymreviews.com/incline-barbell-bench-press
  // Barra en vertical y tocando siempre el mismo punto del pecho (solo en el resumen del buscador, no se abrió): https://breakingmuscle.com/incline-bench-press/
  'press de banca inclinado con barra': {
    purpose: ['Pecho alto, tríceps y hombro delantero.', 'Con el banco a 30-45° el trabajo se queda en el pecho; más vertical pasa al hombro.'],
    steps: [
      'Banco a 30-45°, espalda apoyada, pies firmes en el suelo y agarre algo más ancho que los hombros.',
      'Baja la barra con control hacia el pecho alto, con los codos ni muy abiertos ni muy pegados.',
      'Empuja hacia arriba sin bloquear los codos.',
    ],
    avoid: ['Un banco demasiado vertical.', 'Bajar rápido o rebotar la barra en el pecho.', 'Arquear mucho la zona lumbar para subir más peso.'],
  },
  // Poleas en lo más bajo, en medio y un paso o dos adelante, un pie delante del otro y algo inclinado; palmas hacia delante;
  // subir las manos en arco hasta delante del pecho, a pocos centímetros, sin llegar a la barbilla; codos algo doblados y
  // siempre igual; trabaja sobre todo el pecho alto; fallos: doblar los codos (se vuelve un press), balancear el tronco, subir
  // hasta la barbilla y cargar demasiado: https://legionathletics.com/low-to-high-cable-fly/ (leída entera).
  // Más énfasis en la parte clavicular (pecho alto), codos suaves y hasta las manos a la altura del pecho:
  // https://puregym.com/exercises/chest/chest-fly/cable-flyes (leída entera).
  'cruces en polea baja': {
    purpose: ['Pecho, sobre todo la parte alta.'],
    steps: [
      'Poleas abajo del todo y el mismo peso a cada lado. Ponte en medio, un paso adelante, un pie delante del otro.',
      'Con los codos un poco doblados y las palmas hacia delante, sube las asas en arco hasta juntarlas delante del pecho.',
      'Baja despacio por el mismo arco, sin cambiar el ángulo de los codos.',
    ],
    avoid: ['Doblar los codos para subir: se vuelve un press.', 'Subir las manos hasta la barbilla.', 'Balancear el tronco para acabar la repetición.'],
  },
  // Poleas a la altura del pecho, un paso adelante, pies a la anchura de los hombros, codos algo doblados y siempre igual,
  // juntar las asas en arco apretando el pecho y volver despacio; fallos: bloquear los codos, demasiado peso, arquear la
  // espalda, balancearse: https://www.liftosaur.com/exercises/cable-chest-fly (leída entera).
  // Codos algo doblados y fijos, el movimiento sale del hombro; fallos: doblar tanto los codos que se vuelve un press y
  // coger impulso: https://www.strengthlog.com/standing-cable-chest-fly/ (leída entera).
  'cruces en polea media': {
    purpose: ['Pecho, sobre todo la parte media.'],
    steps: [
      'Poleas a la altura del pecho y el mismo peso a cada lado. Ponte en medio y da un paso adelante.',
      'Con los codos un poco doblados y los brazos en horizontal, junta las asas en arco delante del pecho.',
      'Abre despacio por el mismo arco, sin cambiar el ángulo de los codos.',
    ],
    avoid: ['Doblar los codos al juntar: se vuelve un press.', 'Arquear la espalda o balancearte.', 'Poner tanto peso que no abras del todo.'],
  },
  // Poleas arriba, en medio y un par de pasos adelante, pie adelantado o paralelos, algo inclinado hacia delante; juntar
  // las asas delante del cuerpo con los codos algo doblados y siempre igual (si se doblan más se vuelve un press), el
  // movimiento sale del hombro; desde arriba y hacia abajo trabaja más el pecho bajo; fallos: demasiado peso, balancearse o
  // coger impulso: https://www.strengthlog.com/standing-cable-chest-fly/ (leída entera).
  // Mismo peso a los dos lados, pie adelantado, codos algo doblados y no muy abiertos (solo en el resumen del buscador, no se
  // abrió): https://www.hevyapp.com/lower-chest-workout/
  'cruces en polea (cable crossover)': {
    purpose: ['Pecho, sobre todo la parte baja con las poleas arriba.'],
    steps: [
      'Poleas arriba y el mismo peso a cada lado. Ponte en medio, un paso adelante, un pie delante del otro y algo inclinado.',
      'Con los codos un poco doblados, junta las asas en arco delante del pecho bajo.',
      'Vuelve despacio hasta abrir los brazos, sin cambiar el ángulo de los codos.',
    ],
    avoid: ['Doblar más los codos al juntar: se vuelve un press.', 'Coger impulso o balancearte.', 'Poner tanto peso que no abras del todo.'],
  },
  // Banco a 30-45° (más vertical carga el hombro), empezar con las mancuernas sobre los hombros, escápulas juntas, bajar con
  // control hasta que queden a la altura del pecho alto y subir hasta estirar los brazos; fallos: recorrido corto por exceso
  // de peso y doblar las muñecas: https://www.strengthlog.com/dumbbell-incline-press/ (leída entera).
  // Codos a unos 45° del cuerpo, pies firmes; fallos: banco por encima de 45°, codos muy abiertos o muy pegados, bajar rápido
  // o rebotar, arquear la lumbar: https://www.nasm.org/resource-center/exercise-library/two-arm-incline-dumbbell-chest-press (leída entera)
  'press de banca inclinado con mancuernas': {
    purpose: ['Pecho alto, hombro delantero y tríceps.'],
    steps: [
      'Banco a 30-45°, espalda apoyada y pies firmes en el suelo.',
      'Baja las mancuernas con control hasta los lados del pecho alto, con los codos a unos 45° del cuerpo.',
      'Empuja hasta estirar los brazos sobre el pecho, con las muñecas rectas.',
    ],
    avoid: ['Un banco demasiado vertical.', 'Acortar el recorrido por coger demasiado peso.', 'Bajar rápido o rebotar abajo.'],
  },
  // Músculos, agarre justo por fuera de los hombros, antebrazos verticales, pies a la anchura de la cadera, barra en vertical
  // pegada a la cara, cierre con los codos estirados, abdomen y glúteos apretados, rodillas sin doblar (si no, es un push press)
  // y arquear de más la lumbar: https://stronglifts.com/overhead-press/ (se leyó casi entera; muñecas y codos atrás solo en su resumen)
  // Cabeza que se mete entre los brazos al pasar la barra, barra sobre la mitad del pie y fallos de agarre, apoyo y trayectoria
  // (solo en el resumen del buscador, no se abrió): https://barbell-logic.com/overhead-press-common-mistakes/
  // y https://experiencelife.lifetime.life/article/how-to-set-up-a-barbell-overhead-press/
  'press militar con barra': {
    purpose: ['Hombros y tríceps.', 'El abdomen, la espalda baja y las piernas se quedan firmes para sostener el cuerpo.'],
    steps: [
      'Pies a la anchura de la cadera, agarre justo por fuera de los hombros y la barra sobre los hombros, con los antebrazos verticales.',
      'Aprieta abdomen y glúteos y sube la barra en vertical, pegada a la cara; mete la cabeza entre los brazos al pasarla.',
      'Acaba con los codos estirados y la barra sobre los hombros y los pies. Baja con control.',
    ],
    avoid: ['Doblar las rodillas para ayudarte: eso ya es otro ejercicio.', 'Echarte hacia atrás arqueando la zona lumbar.', 'Doblar las muñecas o llevar los codos por detrás de la barra.'],
  },
  // Músculos, pies a la anchura de la cadera, agarre a la anchura de los hombros, barra sobre el medio del pie, espalda neutra,
  // dorsales, empujar el suelo, cadera y pecho suben a la vez, barra pegada a las piernas, cierre sin echarse atrás, bajada
  // controlada, y fallos (cadera que sube antes, barra que se aleja, rebotar): https://stronglifts.com/deadlift/
  // (leída la mitad de la página; los fallos de «no tocar el suelo», «sentadilla» y «encogerse arriba» solo en su resumen, no se usan)
  // Barra pegada a las piernas, espalda neutra y dorsales; fallos de redondear la lumbar y subir la cadera antes
  // (solo en el resumen del buscador, no se abrieron): https://experiencelife.lifetime.life/article/how-to-set-up-a-barbell-deadlift/
  // y https://puregym.com/exercises/legs/hamstring-exercises/deadlifts/conventional-deadlift
  'peso muerto': {
    purpose: ['Espalda, glúteos, isquios y cuádriceps.', 'El agarre y los antebrazos sujetan la barra; los brazos no tiran.'],
    steps: [
      'Pies a la anchura de la cadera, barra sobre el medio del pie y agarre a la anchura de los hombros.',
      'Espalda recta, pecho arriba y dorsales apretados. Empuja el suelo con las piernas y sube la barra pegada a las piernas.',
      'Acaba de pie, con cadera y rodillas estiradas, sin echarte hacia atrás. Baja con control.',
    ],
    avoid: ['Subir la cadera antes que el pecho.', 'Redondear la zona lumbar o dejar que la barra se aleje de las piernas.', 'Rebotar la barra en el suelo entre repeticiones.'],
  },
  // Músculos (pectoral mayor, con tríceps y deltoides anterior de apoyo), pies planos en el suelo, omóplatos juntos, agarre algo
  // más ancho que los hombros, bajar con control y empujar hasta extender los brazos, y fallos (codos demasiado abiertos, arco lumbar
  // excesivo, bajar rápido o con demasiado peso): https://www.nasm.org/resource-center/exercise-library/barbell-bench-press (leída entera)
  // Pulgares alrededor de la barra, glúteos y pies sin despegar, codos a unos 75° del torso (no 90°), antebrazos verticales abajo y muñecas rectas:
  // https://stronglifts.com/bench-press/ (leída solo la primera parte literal; la lista de errores sale del resumen de la página)
  'press de banca con barra': {
    purpose: ['Sobre todo pecho.', 'Los hombros (parte delantera) y el tríceps ayudan.'],
    steps: [
      'Tumbado, con los pies planos en el suelo, los glúteos en el banco y los omóplatos juntos. Agarre algo más ancho que los hombros, con los pulgares alrededor de la barra.',
      'Baja la barra con control hasta el pecho, con los codos medio cerrados (unos 75° del torso) y los antebrazos verticales.',
      'Empuja hasta extender los brazos, sin despegar glúteos, cabeza ni pies.',
    ],
    avoid: ['Abrir los codos hasta los 90°.', 'Levantar los glúteos o los pies, o arquear demasiado la espalda.', 'Doblar las muñecas, bajar la barra deprisa o usar demasiado peso.'],
  },
  // Asiento a 90° con las espinillas detrás del rodillo, espalda en el respaldo, agarrar las asas, extender hasta que las
  // piernas queden paralelas al suelo empezando por el cuádriceps, bajar despacio y con control, músculos (los cuatro
  // vastos y el recto femoral) y fallos (arquear la espalda, bloquear las rodillas, dejar caer las piernas):
  // https://barbend.com/leg-extension/ (leída entera; es la única fuente leída: las de NASM e ISSA dieron 404)
  'extension de cuadriceps': {
    purpose: ['Solo cuádriceps.'],
    steps: [
      'Ajusta el asiento para tener las rodillas a 90° y el rodillo sobre la parte baja de las espinillas. Espalda en el respaldo y manos en las asas.',
      'Estira las piernas hasta dejarlas paralelas al suelo, empezando el movimiento con el cuádriceps.',
      'Baja despacio y con control, sin dejar caer las piernas.',
    ],
    avoid: ['Arquear la espalda para subir más peso.', 'Bloquear de golpe las rodillas arriba.', 'Dejar caer el peso al bajar.'],
  },
  // Músculos (cuádriceps y glúteos; isquios, aductores y core ayudan), espalda y cabeza en el respaldo, pies a la anchura de la cadera
  // con las puntas algo hacia fuera, rodillas a unos 90°, no bloquear las rodillas, bajar con control, y fallos (rodillas hacia
  // dentro, bloquear, pasarse de 90°, cadera que se mueve): https://www.nasm.org/resource-center/exercise-library/leg-press (leída entera).
  // Pies más altos = más glúteo e isquios, más bajos = más cuádriceps; talones pegados; la zona lumbar y los glúteos
  // se despegan del respaldo si se baja demasiado; no hacer medias repeticiones:
  // https://www.issaonline.com/blog/post/leg-press-exercise-guide-plus-common-mistakes (leída entera)
  'prensa de piernas': {
    purpose: ['Sobre todo cuádriceps y glúteos.', 'Los isquiotibiales y los aductores ayudan.'],
    steps: [
      'Espalda y cabeza apoyadas en el respaldo, y los pies planos en la plataforma, a la anchura de la cadera y con las puntas algo hacia fuera.',
      'Suelta los seguros y baja con control hasta unos 90° de rodilla, sin que la cadera ni la zona lumbar se despeguen del respaldo.',
      'Empuja con todo el pie hasta estirar las piernas, sin bloquear las rodillas.',
    ],
    avoid: ['Meter las rodillas hacia dentro.', 'Bloquear las rodillas arriba.', 'Bajar tanto que se levanta la cadera, levantar los talones o hacer medias repeticiones.'],
  },
  // Músculos (cuádriceps sobre todo, glúteos más al bajar más), espalda y cabeza en el respaldo con la cabeza entre las hombreras,
  // pies en la plataforma a la altura de las rodillas o algo por delante, soltar los seguros, bajar hasta que la cadera quede
  // más abajo que las rodillas sin forzar, empujar la plataforma, y fallos (pies demasiado altos, cadera que se despega del
  // respaldo, empujar con los brazos): https://barbend.com/hack-squat-machine/ (leída entera)
  'sentadilla hack': {
    purpose: ['Sobre todo cuádriceps.', 'Los glúteos trabajan más cuanto más bajas.'],
    steps: [
      'Espalda y cabeza en el respaldo, con la cabeza entre las hombreras. Pies en la plataforma, a la altura de las rodillas o algo por delante.',
      'Suelta los seguros y baja con control hasta que la cadera quede más abajo que las rodillas, sin forzar.',
      'Empuja fuerte contra la plataforma para subir.',
    ],
    avoid: ['Poner los pies demasiado altos en la plataforma.', 'Despegar la cadera del respaldo.', 'Empujar con los brazos en las asas o con las manos en las rodillas.'],
  },
  // Músculos (cuádriceps y glúteos principales; isquios, aductores y core ayudan), de espaldas al banco con el empeine del pie de
  // atrás apoyado, mancuernas a los lados, tronco erguido, bajar hasta el muslo de delante paralelo al suelo, subir empujando con la
  // pierna de delante, y fallos (inclinarse hacia delante, rodilla hacia dentro, no bajar lo suficiente):
  // https://www.nasm.org/resource-center/exercise-library/bulgarian-split-squat (leída entera).
  // Pie de delante más cerca del banco = más cuádriceps, más lejos = más glúteo e isquios; pies a la anchura de la cadera;
  // empujar con el talón de delante; la rodilla de atrás no debe girarse hacia fuera:
  // https://www.garagegymreviews.com/bulgarian-split-squat (leída entera)
  'sentadilla bulgara': {
    purpose: ['Sobre todo cuádriceps y glúteos, pierna a pierna.', 'Los isquiotibiales, los aductores y el core ayudan.'],
    steps: [
      'De espaldas al banco, apoya en él el empeine del pie de atrás. Pie de delante plano y adelantado, y una mancuerna en cada mano a los lados.',
      'Baja la cadera en vertical hasta que el muslo de delante quede paralelo al suelo, con el tronco erguido.',
      'Sube empujando con el talón del pie de delante.',
    ],
    avoid: ['Inclinar el tronco hacia delante.', 'Meter la rodilla de delante hacia dentro.', 'Quedarse corto al bajar.'],
  },
  // Músculos (isquiotibiales; gemelos de apoyo), espalda en el respaldo, rodillo justo por encima de los tobillos, llevar los talones
  // hacia los glúteos con control, volver sin llegar a estirar del todo, y fallos (demasiado peso y tirones, recorrido corto, ir
  // deprisa, mover la cadera): https://www.nasm.org/resource-center/exercise-library/seated-leg-curl (leída entera).
  // Rodillas alineadas con el eje de la máquina, almohadilla apretada sobre los muslos, agarrar las asas, flexionar hasta unos 90°
  // y volver con control: https://repfitness.com/blogs/training/seated-leg-curls (leída entera)
  'curl femoral sentado': {
    purpose: ['Isquiotibiales.', 'Los gemelos ayudan.'],
    steps: [
      'Espalda en el respaldo, rodillas a la altura del eje de la máquina, la almohadilla apretada sobre los muslos y el rodillo justo por encima de los tobillos. Manos en las asas.',
      'Flexiona las rodillas y lleva los talones hacia abajo y atrás hasta unos 90°.',
      'Vuelve despacio, sin llegar a estirar del todo las piernas.',
    ],
    avoid: ['Coger tanto peso que salga a tirones.', 'Mover la cadera o despegarla del asiento.', 'Hacer medio recorrido o ir deprisa.'],
  },
  // Pies en un step algo más separados que los hombros, retroceder hasta que los talones queden fuera, mancuernas a los lados con
  // las palmas hacia dentro, bajar los talones hasta notar el estiramiento y subir empujando con la parte delantera del pie:
  // https://sweat.com/exercises/standing-dumbbell-calf-raise.md (leída entera).
  // Gemelo (gastrocnemio) con las piernas rectas y sóleo sobre todo con las rodillas dobladas; rodillas sin bloquear; subir hasta
  // contraer del todo, aguantar un segundo arriba, bajar despacio hasta estirar del todo; fallo: no contraer ni estirar del todo:
  // https://us.myprotein.com/thezone/training/calf-raise-exercise-how-to-common-mistakes/ (leída entera)
  'elevacion de gemelos de pie': {
    purpose: ['Gemelos, sobre todo el gastrocnemio (el de las piernas rectas).', 'El sóleo trabaja más con las rodillas dobladas.'],
    steps: [
      'Sube a un step con la parte delantera de los pies y los talones fuera del borde. Una mancuerna en cada mano a los lados.',
      'Baja los talones despacio hasta notar el estiramiento en la pantorrilla.',
      'Sube empujando con la punta del pie lo más alto que puedas, aguanta un segundo arriba y vuelve a bajar despacio.',
    ],
    avoid: ['Quedarse corto: sin estirar abajo ni apretar arriba.', 'Ir a rebotes o deprisa.', 'Bloquear las rodillas.'],
  },
  // Músculos (bíceps, braquial y braquiorradial), palmas a los muslos, codos quietos, subir hasta que las muñecas pasen algo
  // de los codos, bajar los dos a la vez; fallos: demasiado peso, balancearse, codos que se mueven:
  // https://www.hevyapp.com/exercises/how-to-hammer-curl-dumbbell/ (leída entera).
  // Palmas neutras todo el recorrido, pasar de la horizontal sin que el codo se separe, pausa arriba; fallos: impulso con el
  // cuerpo, ir deprisa, encoger los hombros, codos que se van: https://www.garagegymreviews.com/how-to-do-hammer-curls (leída entera)
  'curl martillo': {
    purpose: ['Braquial y braquiorradial (el músculo de fuera del antebrazo), además del bíceps.'],
    steps: [
      'De pie, una mancuerna en cada mano con las palmas mirando a los muslos.',
      'Sube doblando solo los codos, pegados al cuerpo, con las palmas mirándose todo el rato, hasta pasar la horizontal.',
      'Aguanta un momento arriba y baja despacio hasta estirar.',
    ],
    avoid: ['Coger impulso o balancearte.', 'Separar los codos del cuerpo o encoger los hombros.', 'Girar las muñecas.'],
  },
  // Deltoides lateral (y algo el frontal), brazos casi rectos con los codos algo doblados, subir hasta que los brazos queden
  // horizontales sin pasar de los hombros, bajar con control; fallos: mucho peso, balancearse, bloquear los codos:
  // https://www.strengthlog.com/dumbbell-lateral-raise/ (leída entera).
  // Palmas hacia dentro al empezar, aguantar un segundo arriba y bajar despacio, sin impulso; no subir muy por encima de los
  // hombros ni llevar las mancuernas hacia delante: https://www.hevyapp.com/exercises/how-to-lateral-raise-dumbbell/ (leída entera)
  'elevaciones laterales con mancuernas': {
    purpose: ['Hombro, sobre todo la parte del lado (deltoides lateral).'],
    steps: [
      'De pie, una mancuerna en cada mano a los lados, con las palmas hacia dentro.',
      'Sube los brazos hacia los lados, con los codos un poco doblados, hasta la altura de los hombros.',
      'Aguanta un segundo arriba y baja despacio.',
    ],
    avoid: ['Coger impulso o balancearte.', 'Subir por encima de los hombros o encogerlos.', 'Llevar las mancuernas hacia delante.'],
  },
  // Cuerda en la polea alta, un paso atrás, pies a la anchura de los hombros, codos pegados al cuerpo y fijos, solo se mueve
  // el codo; fallos: arquear la espalda o inclinarse demasiado y demasiado peso: https://www.strengthlog.com/tricep-pushdown-with-rope/ (leída entera).
  // Polea en lo más alto, rodillas y cadera algo flexionadas, espalda neutra, agarre con las palmas enfrentadas; fallos:
  // codos abiertos (el hombro hace el trabajo), impulso y recorrido incompleto: https://fitnessvolt.com/rope-tricep-extension/ (leída entera).
  'extension de triceps en polea (cuerda)': {
    purpose: ['Tríceps, las tres cabezas.'],
    steps: [
      'Cuerda en la polea alta. Da un paso atrás, pies a la anchura de los hombros y rodillas algo flexionadas.',
      'Con los codos pegados al cuerpo y doblados a 90°, agarra los dos extremos con las palmas enfrentadas.',
      'Estira los codos hasta bajar la cuerda junto a los muslos y sube despacio hasta los 90°, sin mover los brazos.',
    ],
    avoid: ['Abrir los codos o adelantarlos: trabaja el hombro.', 'Inclinarte o arquear la espalda para empujar.', 'Poner tanto peso que no estires del todo.'],
  },
  // Barra recta en la polea más baja, agarre con las palmas arriba, un paso atrás, codos pegados al cuerpo, subir hasta los
  // hombros y estirar del todo abajo; fallos: abrir los codos, impulso y recorrido corto: https://www.healthline.com/health/fitness/cable-curl (leída entera).
  // Polea abajo del todo, escápulas atrás y pecho arriba, subir la barra lo más cerca posible de los hombros y bajar despacio;
  // fallos: no pegar los codos, recorrido corto: https://www.garagegymreviews.com/cable-biceps-curl (leída entera).
  // Pocos pasos atrás para no perder tensión al bajar; la parte alta del brazo quieta, solo se doblan los codos; fallos: demasiado
  // peso (el brazo se va hacia delante) y quedarse muy cerca de la torre: https://barbend.com/cable-biceps-curl/ (leída entera).
  'curl en polea': {
    purpose: ['Bíceps, con tensión constante durante todo el recorrido.'],
    steps: [
      'Polea abajo del todo y barra recta. Agárrala con las palmas hacia arriba y da un paso atrás, pies a la anchura de los hombros.',
      'Con los codos pegados al cuerpo y los brazos estirados, sube la barra hasta los hombros.',
      'Baja despacio hasta estirar del todo los brazos.',
    ],
    avoid: ['Abrir los codos o adelantarlos.', 'Balancear el cuerpo para subir.', 'Cortar el recorrido arriba o abajo.'],
  },
  // Barra recta en la parte alta de la polea con agarre por encima (pronado), codos cerca del cuerpo, bajar hasta los muslos,
  // aguantar un segundo y subir sin mover los codos; fallos: demasiado peso (se levanta el tronco y se arquea la espalda):
  // https://us.humankinetics.com/blogs/excerpt/cable-push-down (leída entera).
  // Codos contra las costillas como si hubiera un eje, hombros quietos y extender solo el codo; fallos: demasiado peso, acortar
  // el recorrido, tirar hacia el cuerpo en lugar de empujar hacia abajo: https://www.garagegymreviews.com/tricep-pushdown (leída entera, con cuerda).
  'extension de triceps en polea (barra)': {
    purpose: ['Tríceps, las tres cabezas.'],
    steps: [
      'Barra recta en la polea alta. Agárrala por encima, con las palmas hacia abajo, pies a la anchura de los hombros.',
      'Con los codos pegados al cuerpo y doblados a 90°, empuja la barra hacia abajo hasta estirar los brazos junto a los muslos.',
      'Sube despacio hasta los 90°, sin mover los codos.',
    ],
    avoid: ['Abrir o adelantar los codos.', 'Inclinarte o arquear la espalda para empujar.', 'Poner tanto peso que no estires del todo.'],
  },
  // Polea en el ajuste más bajo, de lado a la máquina, pies a la anchura de los hombros y rodillas algo flexionadas, brazo
  // junto al cuerpo, subir con una ligera flexión del codo hasta la altura del hombro (paralelo al suelo) y bajar con control;
  // fallos: impulso y encoger los hombros: https://liftosaur.com/exercises/cable-lateral-raise (leída entera).
  // Pecho fuera, hombros atrás, codo flexionado 10-30° y sin rotar el brazo al subir, parar un momento arriba y bajar despacio:
  // https://www.healthline.com/nutrition/cable-lateral-raise (leída entera).
  // Asa en la polea inferior, subir hasta que el brazo quede horizontal y bajar con control; fallo: peso demasiado alto, mejor
  // pecar de ligero y sentir el deltoides: https://www.strengthlog.com/cable-lateral-raise/ (leída entera).
  'elevaciones laterales en polea': {
    purpose: ['Deltoides lateral, la parte del hombro que da anchura.'],
    steps: [
      'Polea abajo del todo. Colócate de lado a la torre, pies a la anchura de los hombros, y agarra el asa con la mano más lejana, cruzando el cable por delante del cuerpo.',
      'Con el codo algo flexionado, sube el brazo hacia el lateral hasta la altura del hombro, sin rotarlo.',
      'Baja despacio hasta junto al muslo, sin dejar que el peso tire de ti.',
    ],
    avoid: ['Balancear el cuerpo para subir.', 'Encoger los hombros hacia las orejas.', 'Poner tanto peso que ya no sientas el hombro.'],
  },
  // Cuerda en la polea a la altura de los hombros, agarre por encima con los pulgares arriba, tirar hacia la cara con los codos
  // altos y abiertos, juntar los omóplatos; fallos: encoger los trapecios, demasiado peso, bajar los codos y balancear el tronco:
  // https://www.garagegymreviews.com/face-pulls (leída entera).
  // Polea aproximadamente a la altura de los ojos, llevar los codos atrás al tirar y devolver la cuerda con control; fallos:
  // tirar con los brazos en vez de con los deltoides posteriores, poco recorrido y movimientos bruscos:
  // https://www.nasm.org/resource-center/exercise-library/face-pull (leída entera).
  // Puños junto a las sienes y codos a la altura de los hombros al final (resumen de la búsqueda de Breaking Muscle, no leída entera).
  'face pull': {
    purpose: ['Deltoides posterior y parte alta de la espalda, que sujetan el hombro.'],
    steps: [
      'Cuerda en la polea a la altura de los ojos. Agárrala con las palmas hacia abajo y da un paso atrás con los brazos estirados.',
      'Tira de la cuerda hacia la cara, llevando los codos atrás, abiertos y altos, a la altura de los hombros, hasta que las manos queden junto a las orejas.',
      'Aprieta los omóplatos un momento y vuelve despacio hasta estirar los brazos.',
    ],
    avoid: ['Bajar los codos: trabajas otra musculatura.', 'Encoger los hombros o balancear el tronco para tirar.', 'Poner tanto peso que acortes el recorrido.'],
  },
  // Muslos bien sujetos bajo el rodillo, inclinar el tronco atrás como mucho 30°, fijar los omóplatos abajo, llevar los codos
  // hacia el suelo y junto a los costados hasta que la barra toque o casi toque el pecho, y subir con control:
  // https://www.acefitness.org/resources/everyone/exercise-library/158/seated-lat-pulldown/ (extractos del buscador).
  // Postura alta, inclinación de unos 20-30° y varios agarres válidos:
  // https://blog.nasm.org/biomechanics-of-the-lat-pulldown (resumen del buscador).
  // Tras la nuca: más deltoides posterior y bíceps y más tensión en el hombro; se recomienda por delante:
  // https://bodybuilding.com/fun/front-vs-rear-pull-downs-which-is-better.html (resumen del buscador).
  'jalon al pecho': {
    purpose: ['Dorsal ancho, la espalda «en V». También trabaja el bíceps.'],
    steps: [
      'Sujeta bien los muslos bajo los rodillos y agarra la barra algo más ancho que los hombros, con las palmas al frente.',
      'Echa el tronco un poco atrás y baja los hombros antes de tirar.',
      'Lleva los codos hacia abajo, junto a los costados, hasta que la barra llegue a la parte alta del pecho.',
      'Sube despacio hasta estirar los brazos.',
    ],
    avoid: ['Bajar la barra tras la nuca.', 'Balancearte o echarte mucho atrás para mover más peso.', 'Encoger los hombros hacia las orejas.'],
  },
  // Agarre cerrado (maneral en V, palmas enfrentadas): pecho fuera, hombros abajo, codos a los costados, sin impulso:
  // https://www.nfpt.com/?p=8954, https://www.garagegymreviews.com/close-grip-pulldown y
  // https://legionathletics.com/close-grip-lat-pulldown (resumen del buscador).
  'jalon al pecho agarre cerrado': {
    purpose: ['Dorsal ancho y zona media de la espalda. También trabaja el bíceps.'],
    steps: [
      'Sujeta los muslos bajo los rodillos y coge el maneral con las palmas enfrentadas.',
      'Saca el pecho y baja los hombros antes de tirar.',
      'Lleva los codos hacia abajo, pegados a los costados, hasta que el maneral llegue a la parte alta del pecho.',
      'Vuelve despacio hasta estirar los brazos.',
    ],
    avoid: ['Tirar con impulso o balancearte hacia atrás.', 'Arquear la zona lumbar.', 'Tirar solo con los brazos.'],
  },
  // Agarre inverso (palmas hacia ti) a la anchura de los hombros, sin arquear la zona lumbar, sin impulso y sin bajar de más:
  // https://www.puregym.com/exercises/back/lat-exercises/reverse-grip-lat-pulldown/,
  // https://barbend.com/reverse-grip-lat-pulldown/ y
  // https://www.muscleandstrength.com/exercises/reverse-grip-lat-pull-down.html (resumen del buscador).
  'jalon al pecho agarre inverso': {
    purpose: ['Dorsal ancho, con más trabajo del bíceps.'],
    steps: [
      'Sujeta los muslos bajo los rodillos y agarra la barra a la anchura de los hombros, con las palmas hacia ti.',
      'Saca el pecho y baja los hombros antes de tirar.',
      'Lleva los codos hacia abajo, pegados a los costados, hasta que la barra llegue a la parte alta del pecho.',
      'Sube despacio hasta estirar los brazos.',
    ],
    avoid: ['Tirar con impulso o balancearte hacia atrás.', 'Arquear la zona lumbar.', 'Bajar la barra más allá del pecho.'],
  },
  // Tras la nuca pide más movilidad y carga más el hombro; las fuentes recomiendan por delante:
  // https://livestrong.com/article/13769639-behind-the-neck-lat-pulldown,
  // https://bodybuilding.com/fun/front-vs-rear-pull-downs-which-is-better.html y
  // https://brookbushinstitute.com/articles/lat-pull-down (resumen del buscador).
  'jalon tras nuca': {
    purpose: ['Espalda (dorsal). Exige más al hombro que el jalón por delante, que es la opción más segura.'],
    steps: [
      'Sujeta los muslos bajo los rodillos y agarra la barra ancho, con las palmas al frente.',
      'Inclina un poco la cabeza y baja los hombros antes de tirar.',
      'Baja la barra despacio por detrás hasta la base del cuello, con peso ligero.',
      'Sube despacio hasta estirar los brazos.',
    ],
    avoid: ['Hacerlo con dolor de hombro o poca movilidad.', 'Usar mucho peso o dar tirones.', 'Forzar el cuello hacia delante o golpearlo con la barra.'],
  },
  // De rodillas, goma anclada arriba, agarre algo más ancho que los hombros, codos a las costillas:
  // https://fitbod.me/exercises/handle-band-lat-pulldown, https://www.rehabhero.ca/exercise/banded-lat-pulldown y
  // https://livestrong.com/article/13729268-resistance-band-workout-mistakes (resumen del buscador).
  // Escápulas juntas, pies empujando el suelo, bajar hasta el pecho y empujar arriba y hacia dentro:
  // https://barbend.com/Dumbbell-Bench-Press (leída entera). Palmas hacia los pies: foto de free-exercise-db.
  'press de banca con mancuernas': {
    purpose: ['Pecho. También trabaja la parte delantera del hombro y el tríceps.'],
    steps: [
      'Túmbate en el banco con los pies apoyados en el suelo y junta las escápulas.',
      'Empieza con los brazos estirados sobre el pecho y las palmas hacia los pies.',
      'Baja despacio, abriendo un poco, hasta que las mancuernas queden a los lados del pecho.',
      'Empuja hacia arriba y hacia dentro, sin perder la tensión de la espalda.',
    ],
    avoid: ['Coger demasiado peso: cuesta más controlarlo que con la barra.', 'Bajar a medias.', 'Soltar las escápulas o levantar los pies.'],
  },
  // Manos a la anchura de los hombros o un pelo menos, codos cerca del cuerpo, barra a la parte baja del pecho:
  // https://barbend.com/close-grip-bench-press (leída entera).
  'press de banca con agarre cerrado': {
    purpose: ['Tríceps. También trabaja el pecho y la parte delantera del hombro.'],
    steps: [
      'Túmbate en el banco con los pies apoyados en el suelo y junta las escápulas.',
      'Coge la barra con las manos a la anchura de los hombros o un pelo menos, rodeándola con los pulgares.',
      'Baja despacio hasta la parte baja del pecho, con los codos cerca del cuerpo.',
      'Empuja hacia arriba hasta estirar los brazos.',
    ],
    avoid: ['Juntar demasiado las manos: fuerza muñecas y hombros.', 'Abrir los codos: el trabajo se va al pecho.', 'Coger demasiado peso y perder la técnica.'],
  },
  // Pies sujetos, manos algo más abiertas que los hombros y bajar con control:
  // https://www.coachweb.com/exercises/chest-exercises/189/decline-bench-press (leída entera). Barra a la parte baja
  // del pecho: https://bodybuilding.com/exercises/decline-barbell-bench-press (resumen del buscador).
  'press de banca declinado con barra': {
    purpose: ['Pecho, sobre todo la parte baja.'],
    steps: [
      'Túmbate en el banco declinado y sujeta bien los pies en los rodillos.',
      'Coge la barra con las manos algo más abiertas que los hombros.',
      'Baja despacio hasta la parte baja del pecho.',
      'Empuja hacia arriba hasta estirar los brazos.',
    ],
    avoid: ['No asegurar los pies: puedes resbalar del banco.', 'Bajar la barra hacia el cuello.', 'Rebotar la barra en el pecho.'],
  },
  // Declinado con mancuernas (pies sujetos, recorrido hasta los lados del pecho, sin juntarlas arriba):
  // https://www.coachweb.com/exercises/chest-exercises/189/decline-bench-press
  'press de banca declinado con mancuernas': {
    purpose: ['Pecho, sobre todo la parte baja.'],
    steps: [
      'Túmbate en el banco declinado y sujeta bien los pies en los rodillos.',
      'Empieza con los brazos estirados sobre el pecho y las palmas hacia los pies.',
      'Baja despacio y en vertical hasta que las mancuernas queden a los lados del pecho.',
      'Empuja hacia arriba hasta estirar los brazos, sin chocar las mancuernas.',
    ],
    avoid: ['No asegurar los pies: puedes resbalar del banco.', 'Bajar las mancuernas hacia la cara o el cuello.', 'Chocar las mancuernas arriba: el pecho pierde tensión.'],
  },
  // Banco a media altura del pecho, topes justo por debajo, escápulas juntas, giro de muñecas para soltar y enganchar:
  // https://barbend.com/smith-machine-bench-press/ (leída entera; no da la anchura del agarre: «algo más abierta que los hombros» es la del press de banca habitual).
  'press de banca en maquina smith': {
    purpose: ['Pecho, con ayuda del tríceps y la parte delantera del hombro.'],
    steps: [
      'Coloca el banco para que la barra baje a la mitad del pecho y pon los topes justo por debajo.',
      'Con los pies en el suelo y las escápulas juntas, coge la barra algo más abierta que los hombros y gira las muñecas para soltarla.',
      'Baja despacio hasta el pecho sin perder la postura.',
      'Empuja hasta estirar los brazos. Al terminar, gira las muñecas y engancha la barra.',
    ],
    avoid: ['Entrenar sin colocar los topes.', 'Poner tanto peso que apenas dobles los codos.', 'Forzar los hombros para bajar más de lo que te permite el recorrido fijo.'],
  },
  // Asiento con los mangos a media altura del pecho, espalda apoyada, codos a unos 45°, hombros atrás y abajo, empujar sin bloquear los codos:
  // https://www.nasm.org/resource-center/exercise-library/chest-press-machine (leída entera; allí el agarre es con las palmas mirándose, aquí se deja «agarra los mangos»).
  'press en maquina': {
    purpose: ['Pecho, con ayuda del tríceps y la parte delantera del hombro.'],
    steps: [
      'Ajusta el asiento para que los mangos queden a la altura de la mitad del pecho, con la espalda apoyada y los pies en el suelo.',
      'Agarra los mangos con los codos a unos 45° del cuerpo y los hombros atrás y abajo.',
      'Empuja hacia delante hasta estirar los brazos sin bloquear los codos.',
      'Vuelve despacio, controlando el peso y manteniendo la tensión en el pecho.',
    ],
    avoid: ['Poner tanto peso que tengas que coger impulso.', 'Mover los mangos a tirones o sin recorrido completo.', 'Bloquear los codos arriba.'],
  },
  // Mangos entre la mitad del pecho y las clavículas, talón de la mano y muñecas rectas, empujar hacia la línea de los ojos, sin rebotar:
  // https://breakingmuscle.com/chest-press-machine/ (apartado «Incline Chest Press Machine»; leída en su mayor parte) y
  // https://www.uwo.ca/campusrec/orientation/equipment_guides/chest.html. Ninguna da el ángulo de los codos, por eso no se dice.
  'press inclinado en maquina': {
    purpose: ['Pecho, con ayuda del tríceps y la parte delantera del hombro.'],
    steps: [
      'Ajusta el asiento para que los mangos queden entre la mitad del pecho y las clavículas, con la espalda y los hombros contra el respaldo y los pies en el suelo.',
      'Agarra los mangos apoyándolos en el talón de la mano, con las muñecas rectas y los hombros abajo, sin encogerlos.',
      'Empuja hacia delante y arriba, hacia la línea de los ojos, hasta casi estirar los codos.',
      'Vuelve despacio hasta notar el estiramiento en el pecho, sin rebotar.',
    ],
    avoid: [
      'Agarrar el mango por el centro de la palma, con la muñeca doblada hacia atrás.',
      'Rebotar abajo para coger impulso.',
      'Bajar tanto que el pecho caiga y los hombros se adelanten.',
    ],
  },
  // Mano y rodilla del mismo lado en el banco, palma hacia el banco, codo pegado, mancuerna hacia la cadera, sin girar el tronco:
  // https://www.puregym.com/exercises/back/rows/single-arm-dumbbell-row/, https://breakingmuscle.com/single-arm-dumbbell-row/ y
  // https://www.coachweb.com/dumbbell-exercises/7380/how-to-do-the-one-arm-dumbbell-row. REP Fitness prefiere los dos pies en el suelo:
  // https://repfitness.com/blogs/training/how-to-do-dumbbell-rows-and-why. Ninguna da el ángulo del tronco.
  'remo con mancuerna a una mano': {
    purpose: ['Espalda (dorsal ancho y parte media). También trabaja el bíceps y la parte de atrás del hombro.'],
    steps: [
      'Apoya en el banco la mano y la rodilla del mismo lado, con el otro pie en el suelo y la espalda plana.',
      'Deja colgar la mancuerna con el brazo estirado y la palma mirando al banco.',
      'Lleva el codo hacia atrás, pegado al cuerpo, hasta que la mancuerna quede junto a la cadera.',
      'Baja despacio hasta estirar el brazo. Al acabar, cambia de lado.',
    ],
    avoid: [
      'Girar el tronco o redondear la espalda.',
      'Separar el codo o tirar hacia el hombro en vez de hacia la cadera.',
      'Usar tanto peso que tengas que coger impulso.',
    ],
  },
  // Sentado e inclinado sobre los muslos, palmas mirándose, codos algo doblados y guiando, hasta la altura de los hombros:
  // https://barbend.com/reverse-flye/ y https://www.garagegymreviews.com/reverse-fly-exercise
  'pajaros (elevacion posterior)': {
    purpose: ['Parte de atrás del hombro. También trabaja la parte media de la espalda, entre los omóplatos.'],
    steps: [
      'Siéntate en el borde del banco e inclina el tronco sobre los muslos, con la espalda recta.',
      'Deja colgar las mancuernas junto a las piernas, con las palmas mirándose y los codos un poco doblados.',
      'Abre los brazos hacia los lados, guiando con los codos, hasta la altura de los hombros.',
      'Junta los omóplatos arriba y baja despacio.',
    ],
    avoid: [
      'Encoger los hombros hacia las orejas.',
      'Redondear la espalda o levantar el tronco para ayudarte.',
      'Usar tanto peso que tengas que coger impulso o no llegues arriba.',
    ],
  },
  // De espaldas a la polea baja, pie contrario adelantado, palma al frente, codo unos centímetros por detrás del tronco y quieto:
  // https://legionathletics.com/bayesian-cable-curl, https://barbend.com/bayesian-curl/ y
  // https://www.bodyspec.com/blog/post/bayesian_curl_guide_for_bigger_stronger_biceps
  'curl bayesian en polea': {
    purpose: ['Bíceps, con el músculo muy estirado al empezar.'],
    steps: [
      'Pon un asa en la polea más baja, cógela con una mano y ponte de espaldas a la máquina.',
      'Da un paso adelante con el pie contrario y deja que el cable te lleve el brazo estirado hacia atrás, con la palma al frente.',
      'Con el codo quieto, un poco por detrás del cuerpo, dobla el brazo y lleva el asa hacia el hombro.',
      'Baja despacio hasta estirar el brazo. Al acabar, cambia de lado.',
    ],
    avoid: [
      'Adelantar el codo al subir.',
      'Echar el cuerpo hacia atrás o sacar la cadera para estirar más.',
      'Coger impulso con el tronco.',
    ],
  },
  // Polea baja, de espaldas, codos altos junto a la cabeza y quietos, palmas enfrentadas, sin arquear la espalda:
  // https://repfitness.com/blogs/training/cable-tricep-overhead-extensions-mastering-form-benefits-and-variations y
  // free-exercise-db (Cable_Rope_Overhead_Triceps_Extension). Lo de la parte larga es anatomía general.
  'extension de triceps sobre la cabeza en polea': {
    purpose: ['Tríceps, sobre todo la parte larga, que se estira al bajar las manos por detrás de la cabeza.'],
    steps: [
      'Pon la cuerda en la polea más baja, cógela con las palmas mirándose y da un paso adelante, de espaldas a la máquina.',
      'Sube los codos junto a la cabeza, con las manos detrás y el abdomen apretado.',
      'Estira los brazos hacia arriba sin mover los codos y para un momento.',
      'Baja despacio las manos por detrás de la cabeza hasta notar el estiramiento.',
    ],
    avoid: [
      'Abrir o mover los codos.',
      'Arquear la espalda.',
      'Usar tanto peso que tengas que ayudarte con el cuerpo.',
    ],
  },
  // Codos bajo los hombros, cuerpo recto, glúteos y muslos apretados, empujar el suelo, sin dejar caer la cadera ni hundir
  // los hombros: https://experiencelife.lifetime.life/article/perfect-your-plank-with-these-expert-cues/ (leída). Cadera
  // alta, cuello en línea y respirar: resumen de búsqueda de varias guías (Goodlife, Speediance, Bustle).
  'plancha abdominal': {
    purpose: ['Abdomen y zona media, que aprende a mantener el tronco firme. También trabajan los hombros, la espalda y los glúteos.'],
    steps: [
      'Apoya los antebrazos y las puntas de los pies, con los codos justo debajo de los hombros.',
      'Aprieta abdomen, glúteos y muslos hasta que el cuerpo quede recto de la cabeza a los talones.',
      'Empuja el suelo con los antebrazos y mira hacia abajo, con el cuello en línea con la espalda.',
      'Aguanta sin dejar de respirar y para cuando empieces a perder la postura.',
    ],
    avoid: [
      'Dejar caer la cadera: carga la zona lumbar.',
      'Subir el culo para que cueste menos.',
      'Hundir el pecho entre los hombros o aguantar la respiración.',
    ],
  },
  // Espalda alta en el borde del banco, recto de hombros a rodillas, rodillas a 90 grados arriba, costillas abajo, pies no
  // demasiado cerca: https://barbend.com/hip-thrusts/ y https://www.garagegymreviews.com/hip-thrust-workout
  'hip thrust con barra': {
    purpose: ['Glúteos. También trabaja la parte de atrás del muslo.'],
    steps: [
      'Siéntate con la espalda contra el borde de un banco y la barra, con almohadilla, sobre el pliegue de la cadera.',
      'Apoya la parte alta de la espalda en el banco y los pies planos, y sujeta la barra con las manos.',
      'Aprieta los glúteos y sube la cadera hasta quedar recto de los hombros a las rodillas, con las rodillas a 90°.',
      'Para un momento arriba y baja despacio.',
    ],
    avoid: [
      'Arquear la zona lumbar o sacar las costillas al subir.',
      'Poner los pies demasiado cerca del culo.',
      'Perder el apoyo de la espalda en el banco.',
    ],
  },
  // Pies en la mitad alta, a la anchura de los hombros, puntas algo hacia fuera, más glúteo e isquio, talones apoyados y
  // zona lumbar sin despegarse: https://powerliftingtechnique.com/leg-press-foot-placement/ y
  // https://www.setforset.com/blogs/news/leg-press-foot-placement
  'prensa de piernas con pies altos': {
    purpose: ['Glúteos e isquiotibiales, más que con los pies en el centro. Los cuádriceps también trabajan.'],
    steps: [
      'Apoya la espalda y la cadera en el respaldo y pon los pies en la parte alta de la plataforma, a la anchura de los hombros y con las puntas algo hacia fuera.',
      'Suelta los seguros y baja despacio, hasta donde puedas sin que la zona lumbar se despegue.',
      'Empuja con el talón y el centro del pie hasta casi estirar las piernas, sin bloquear las rodillas.',
    ],
    avoid: [
      'Que la cadera o la zona lumbar se levanten del respaldo.',
      'Despegar los talones.',
      'Meter las rodillas hacia dentro.',
    ],
  },
  // Punteras en la barra, almohadilla justo por encima de las rodillas, pausa de 2 s abajo y 1 s arriba, sin rebotar:
  // https://legionathletics.com/seated-calf-raise
  'elevacion de gemelos sentado': {
    purpose: ['Gemelos, sobre todo el sóleo, el músculo que queda por debajo.'],
    steps: [
      'Siéntate, apoya las punteras en la barra y ajusta la almohadilla justo por encima de las rodillas.',
      'Sube un poco los talones y quita el seguro.',
      'Baja los talones hasta notar el estiramiento y para un par de segundos.',
      'Empuja con las punteras, sube los talones todo lo que puedas y aguanta un segundo arriba.',
    ],
    avoid: [
      'Rebotar abajo.',
      'Hacer medio recorrido.',
      'Bajar tanto que se te resbalen los pies de la barra.',
    ],
  },
  // Pie entero sobre un cajón estable, empujar con la pierna de arriba y bajar frenando:
  // https://fitnessvolt.com/exercises/dumbbell-step-up/ y https://legionathletics.com/dumbbell-step-up. Rodilla y tronco:
  // resumen de búsqueda (https://livestrong.com/article/13769129-step-up-exercise-mistakes).
  'step-up con mancuernas': {
    purpose: ['Cuádriceps y glúteos. También trabajan los isquiotibiales y los gemelos.'],
    steps: [
      'Ponte frente a un cajón o banco estable, más o menos a la altura de la rodilla o algo más bajo, con una mancuerna en cada mano.',
      'Apoya un pie entero encima.',
      'Empuja con ese pie y sube hasta quedar de pie, sin darte impulso con el de abajo.',
      'Baja despacio, frenando con la pierna que sigue arriba. Haz todas las repeticiones y cambia de lado.',
    ],
    avoid: [
      'Impulsarte con la pierna de abajo.',
      'Dejar el talón fuera del cajón.',
      'Que la rodilla se vaya hacia dentro o inclinar mucho el tronco.',
    ],
  },
  // Rodillo por encima de los tobillos y caderas pegadas: https://www.nasm.org/resource-center/exercise-library/lying-leg-curl.
  // Rodillas a la altura del eje: resumen de búsqueda (https://fitnessvolt.com/24561/lying-leg-curl/).
  'curl femoral tumbado': {
    purpose: ['Isquiotibiales (la parte de atrás del muslo). Los gemelos ayudan.'],
    steps: [
      'Túmbate boca abajo con las rodillas justo fuera del banco, a la altura del eje de la máquina, y el rodillo por encima de los talones.',
      'Agarra las asas y pega la cadera al banco.',
      'Dobla las rodillas y lleva los talones hacia los glúteos.',
      'Baja despacio hasta casi estirar las piernas.',
    ],
    avoid: [
      'Levantar la cadera del banco.',
      'Usar tanto peso que vayas a tirones.',
      'Quedarte a medio recorrido.',
    ],
  },
  // https://www.coachweb.com/tricep-exercises/6053/how-to-do-an-overhead-dumbbell-tricep-extension y
  // https://fitnessvolt.com/seated-dumbbell-overhead-tricep-extension-triceps/
  'extension de triceps sobre la cabeza con mancuerna': {
    purpose: ['Tríceps, sobre todo la parte larga, que se estira al bajar el peso por detrás de la cabeza.'],
    steps: [
      'De pie, sujeta una mancuerna en vertical con las dos manos, con las palmas bajo el disco de arriba.',
      'Súbela por encima de la cabeza con los brazos estirados y el abdomen apretado.',
      'Dobla los codos y bájala despacio por detrás de la cabeza, con los codos cerca de la cabeza y apuntando al frente.',
      'Estira los brazos hacia arriba sin mover los codos.',
    ],
    avoid: [
      'Abrir los codos hacia los lados.',
      'Arquear la espalda.',
      'Quedarte a medio recorrido.',
    ],
  },
  // https://breakingmuscle.com/spider-curl/ y https://www.garagegymreviews.com/spider-curl
  'curl arana': {
    purpose: ['Bíceps, sin que puedas ayudarte con el cuerpo.'],
    steps: [
      'Pon el banco a unos 45° y túmbate boca abajo, con el pecho apoyado y la cabeza por encima del borde.',
      'Coge la barra Z con las palmas hacia arriba y deja los brazos colgando.',
      'Sube la barra doblando solo los codos, que siguen apuntando al suelo.',
      'Baja despacio hasta estirar los brazos.',
    ],
    avoid: [
      'Adelantar los codos al subir.',
      'Despegar el pecho del banco.',
      'Coger impulso.',
    ],
  },
  'jalon con goma': {
    purpose: ['Dorsal ancho (espalda) sin máquina. También trabaja el bíceps.'],
    steps: [
      'Sujeta la goma en un punto alto y firme y arrodíllate unos pasos detrás, de frente, con el tronco erguido.',
      'Coge un extremo con cada mano, palmas mirándose y el pulgar rodeando la goma, y aprieta abdomen y glúteos.',
      'Lleva los codos hacia abajo y un poco atrás, pegados a las costillas, hasta que las manos lleguen a las clavículas.',
      'Aprieta la espalda abajo y vuelve despacio con los brazos estirados hacia el anclaje.',
    ],
    avoid: ['Dejar la goma mal sujeta o usar una gastada.', 'Usar una goma tan dura que pierdas la postura.', 'Arquear la espalda, encoger los hombros o tirar con impulso.'],
  },
  // Brazos estirados, tronco quieto, rodillas algo dobladas, de arriba a la parte alta de los muslos con pausa:
  // https://www.puregym.com/exercises/back/lat-exercises/straight-arm-lat-pulldown/ (leída entera; no da ángulo de inclinación).
  // Tronco inclinado desde la cadera (unos 35-45°, admite hacerlo más erguido):
  // https://www.setforset.com/blogs/news/straight-arm-pulldown (leída entera).
  // Cadera atrás, tronco a 30-45°, codos estirados; más vertical es una versión más fácil:
  // https://www.onnit.com/academy/straight-arm-pulldown (leída entera).
  // Manos algo por encima de los hombros al empezar; si el cuerpo se mueve, dobla más las rodillas:
  // https://breakingmuscle.com/straight-arm-pushdown/ (leída entera).
  // El recorrido del pecho a los muslos y la inclinación suave (unos 30°) los eligió el usuario.
  'pullover en polea alta (brazos rectos)': {
    purpose: ['Dorsal ancho, sin que el bíceps haga el trabajo.'],
    steps: [
      'Barra recta en la polea alta. Agárrala con las palmas hacia abajo, algo más abiertas que los hombros, y da un paso atrás.',
      'Cadera un poco atrás, rodillas algo dobladas y tronco inclinado unos 30°, con la espalda recta y los brazos estirados a la altura del pecho.',
      'Baja la barra en arco hasta los muslos sin doblar los codos, haz una pausa y vuelve despacio a la altura del pecho.',
    ],
    avoid: ['Doblar los codos para tirar.', 'Enderezarte o balancear el tronco para bajar la barra.', 'Encoger o adelantar los hombros.'],
  },
};

export const exerciseGuide = (name: string): ExerciseGuide | undefined => GUIDES[exerciseNameKey(name)];
