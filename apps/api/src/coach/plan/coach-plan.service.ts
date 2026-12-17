import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { type CoachPlan, planMarks, type PlanMark } from "@trainer/shared";
import type { Model } from "mongoose";
import { CoachPlanDoc } from "./coach-plan.schema.js";

const toPlan = (doc: Pick<CoachPlanDoc, "goal" | "checkEveryWeeks" | "phases" | "endDate">): CoachPlan => ({
  goal: doc.goal,
  checkEveryWeeks: doc.checkEveryWeeks,
  phases: doc.phases,
  endDate: doc.endDate,
});

/** El plan hasta una fecha de cada persona. Toda consulta filtra por `userId`. */
@Injectable()
export class CoachPlanService {
  constructor(@InjectModel(CoachPlanDoc.name) private readonly model: Model<CoachPlanDoc>) {}

  async get(userId: string): Promise<CoachPlan | null> {
    const doc = await this.model.findOne({ userId });
    return doc ? toPlan(doc) : null;
  }

  /** Guarda el plan (sustituye al anterior). El día del último aviso se conserva: como mucho uno al día aunque se cambie el plan. */
  async save(userId: string, plan: CoachPlan): Promise<CoachPlan> {
    const doc = await this.model.findOneAndUpdate(
      { userId },
      { $set: { goal: plan.goal, checkEveryWeeks: plan.checkEveryWeeks, phases: plan.phases, endDate: plan.endDate } },
      { upsert: true, new: true },
    );
    return toPlan(doc);
  }

  async remove(userId: string): Promise<void> {
    await this.model.deleteOne({ userId });
  }

  /** Los planes vigentes con un día señalado (control, cambio de fase o meta) en `day` y sin avisar ya. */
  async dueOn(day: string): Promise<{ userId: string; plan: CoachPlan; mark: PlanMark }[]> {
    const docs = await this.model.find({ endDate: { $gte: day }, lastNudgeDay: { $ne: day } });
    const out: { userId: string; plan: CoachPlan; mark: PlanMark }[] = [];
    for (const doc of docs) {
      const plan = toPlan(doc);
      const mark = planMarks(plan).find((m) => m.day === day && m.kind !== "inicio");
      if (mark) out.push({ userId: doc.userId, plan, mark });
    }
    return out;
  }

  /** Reserva el aviso de hoy de forma atómica: solo un servidor lo manda. */
  async claimNudge(userId: string, day: string): Promise<boolean> {
    const res = await this.model.updateOne({ userId, lastNudgeDay: { $ne: day } }, { $set: { lastNudgeDay: day } });
    return res.modifiedCount > 0;
  }

  async removeAll(userId: string): Promise<void> {
    await this.model.deleteMany({ userId });
  }
}
