// Calcula el ciclo en que va cada entrenamiento antiguo a partir de su historial: node --env-file=.env scripts/backfill-cycles.mjs [--apply]
// Sin --apply solo enseña lo que haría (y no escribe nada). Con --apply guarda `cycle` SOLO en los entrenamientos que aún no lo tienen,
// así que se puede repetir sin riesgo.
//
// Un ciclo es una vuelta por todas las rutinas. Se recorren los entrenos de las rutinas del entrenamiento por orden de fecha: cuando ya se
// han hecho todas y llega otro entreno, empieza el ciclo siguiente. Si se hicieron todas y después se pulsó «Nuevo ciclo» (`routinesResetAt`
// del usuario, solo si el entrenamiento es el actual) sin entrenar más, también cuenta como ciclo nuevo.
import mongoose from "mongoose";

const apply = process.argv.includes("--apply");
await mongoose.connect(process.env.MONGODB_URI);
const db = mongoose.connection.db;

const trainings = await db.collection("trainings").find({ cycle: { $exists: false } }).toArray();
const counts = new Map();
let withHistory = 0;
for (const t of trainings) {
  const routineIds = (t.routines ?? []).map((r) => String(r._id));
  let cycle = 1;
  if (routineIds.length > 0) {
    const sessions = await db
      .collection("sessions")
      .find({ userId: t.userId, routineId: { $in: routineIds } }, { projection: { routineId: 1, date: 1 } })
      .sort({ date: 1 })
      .toArray();
    if (sessions.length > 0) withHistory++;
    let done = new Set();
    for (const s of sessions) {
      if (done.size === routineIds.length) {
        cycle++;
        done = new Set();
      }
      done.add(String(s.routineId));
    }
    if (done.size === routineIds.length && sessions.length > 0) {
      const settings = await db.collection("settings").findOne({ userId: t.userId });
      const last = sessions[sessions.length - 1].date;
      if (settings?.activeTrainingId === String(t._id) && settings.routinesResetAt && settings.routinesResetAt > last) cycle++;
    }
  }
  counts.set(cycle, (counts.get(cycle) ?? 0) + 1);
  if (apply) await db.collection("trainings").updateOne({ _id: t._id, cycle: { $exists: false } }, { $set: { cycle } });
}
console.log(`${trainings.length} entrenamientos sin ciclo (${withHistory} con entrenos en su historial).`);
console.log("Ciclo → cuántos:", Object.fromEntries([...counts].sort((a, b) => a[0] - b[0])));
console.log(apply ? "Guardado." : "Prueba en seco: no se ha escrito nada (usa --apply para guardar).");
await mongoose.disconnect();
