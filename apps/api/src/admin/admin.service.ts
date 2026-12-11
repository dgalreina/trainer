import {
  CognitoIdentityProviderClient,
  ListUsersCommand,
  ListUsersInGroupCommand,
  type UserType,
} from "@aws-sdk/client-cognito-identity-provider";
import { ForbiddenException, Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import type { AdminMonth, AdminOverview, AdminUser, AiPlan, AppSuggestion, ModelUsage, SuggestionStatus } from "@trainer/shared";
import { isValidObjectId, type Model } from "mongoose";
import { AccountService } from "../account/account.service.js";
import { CoachUsageService, estimateCostEur, monthKey, type UsageTotals } from "../coach/coach-usage.service.js";
import { aiCreditSince } from "../coach/anthropic.js";
import { DEFAULT_AI_PLAN, MONTHLY_TOKEN_CAP, MONTHLY_VOICE_CHARS } from "../coach/plans.js";
import { VoiceService } from "../coach/voice/voice.service.js";
import { AppSuggestionDoc } from "../coach/proposals/app-suggestion.schema.js";
import { ProfileDoc } from "../profile/profile.schema.js";
import { SettingsService } from "../settings/settings.service.js";

const attr = (user: UserType, name: string) => user.Attributes?.find((a) => a.Name === name)?.Value ?? null;
/** Tope de páginas de Cognito (60 usuarios cada una): suficiente mientras haya pocos usuarios. */
const MAX_PAGES = 20;

/** Todos los tokens: los de entrada (también los de la caché) y los de salida. */
const allTokens = (u: Omit<UsageTotals, "calls">) =>
  u.inputTokens + u.cacheReadTokens + u.cacheWriteTokens + u.outputTokens;

/** Tokens, llamadas y coste en euros de lo gastado con un modelo (nada si no usó ese modelo). */
function modelUsage(u?: UsageTotals): ModelUsage {
  return u ? { calls: u.calls, tokens: allTokens(u), costEur: estimateCostEur(u) } : { calls: 0, tokens: 0, costEur: 0 };
}

function sumModel(list: ModelUsage[]): ModelUsage {
  return {
    calls: list.reduce((s, m) => s + m.calls, 0),
    tokens: list.reduce((s, m) => s + m.tokens, 0),
    costEur: Math.round(list.reduce((s, m) => s + m.costEur, 0) * 10_000) / 10_000,
  };
}

/** Del mes actual hacia atrás hasta el primero con gasto, sin huecos (un mes sin llamadas sale a cero). */
export function monthHistory(rows: (UsageTotals & { month: string })[], current: string): AdminMonth[] {
  const byMonth = new Map(rows.map((r) => [r.month, r]));
  const first = rows.reduce((min, r) => (r.month < min ? r.month : min), current);
  const months: AdminMonth[] = [];
  for (let month = current; month >= first; ) {
    const row = byMonth.get(month);
    months.push({
      month,
      calls: row?.calls ?? 0,
      totalTokens: row ? allTokens(row) : 0,
      costEur: row ? estimateCostEur(row) : 0,
    });
    const [y, m] = month.split("-").map(Number);
    month = monthKey(new Date(Date.UTC(y, m - 2, 1)));
  }
  return months;
}

/** El panel de administración: quién usa la app y cuánta IA gasta. Solo números: nunca conversaciones ni datos de salud. */
@Injectable()
export class AdminService {
  private cognito?: CognitoIdentityProviderClient;

  constructor(
    private readonly usage: CoachUsageService,
    private readonly settings: SettingsService,
    private readonly voice: VoiceService,
    private readonly accounts: AccountService,
    @InjectModel(ProfileDoc.name) private readonly profiles: Model<ProfileDoc>,
    @InjectModel(AppSuggestionDoc.name) private readonly suggestionsModel: Model<AppSuggestionDoc>,
  ) {}

  private client() {
    return (this.cognito ??= new CognitoIdentityProviderClient({ region: process.env.AWS_REGION ?? "eu-west-1" }));
  }

  private async listUsers(command: typeof ListUsersCommand | typeof ListUsersInGroupCommand, input: object): Promise<UserType[]> {
    const users: UserType[] = [];
    let token: string | undefined;
    for (let page = 0; page < MAX_PAGES; page++) {
      const out = await this.client().send(new (command as typeof ListUsersCommand)({ ...input, Limit: 60, ...(token ? { PaginationToken: token } : {}) } as never));
      users.push(...(out.Users ?? []));
      token = out.PaginationToken;
      if (!token) break;
    }
    return users;
  }

  async overview(requested?: string): Promise<AdminOverview> {
    const poolId = process.env.COGNITO_USER_POOL_ID;
    const current = monthKey(new Date());
    // Un mes futuro no tiene nada: se enseña el actual.
    const month = requested && requested < current ? requested : current;
    const [cognitoUsers, admins, usage, history, voiceChars, byModel] = await Promise.all([
      this.listUsers(ListUsersCommand, { UserPoolId: poolId }),
      this.listUsers(ListUsersInGroupCommand, { UserPoolId: poolId, GroupName: "admin" }),
      this.usage.monthByUser(month),
      this.usage.totalsByMonth(),
      this.voice.monthByUser(month),
      this.usage.monthByUserAndModel(month),
    ]);
    const adminIds = new Set(admins.map((u) => attr(u, "sub")));
    const usageById = new Map(usage.map((u) => [u.userId, u]));

    // Cognito manda. El gasto de quien ya no está en Cognito (cuentas borradas, que quedan como «deleted», o usuarios de
    // prueba) cuenta en los totales del mes, pero no sale en la lista: ya no es nadie.
    const known = new Map<string, UserType | null>(cognitoUsers.map((u) => [attr(u, "sub") ?? "", u]));
    for (const u of usage) if (!known.has(u.userId)) known.set(u.userId, null);
    // En un mes pasado solo interesa quien usó la IA entonces (los demás quizá ni existían).
    const ids = [...known.keys()].filter((id) => id && (month === current || usageById.has(id) || voiceChars.has(id)));

    const [plans, states, profiles] = await Promise.all([
      this.settings.aiPlans(ids),
      this.accounts.adminStates(),
      this.profiles.find({ userId: { $in: ids } }, { userId: 1, name: 1 }).lean(),
    ]);
    const names = new Map(profiles.map((p) => [p.userId, p.name]));

    const users: AdminUser[] = ids.map((userId) => {
      const cognitoUser = known.get(userId) ?? null;
      const isAdmin = adminIds.has(userId);
      const plan: AiPlan = isAdmin ? "pro" : (plans.get(userId) ?? DEFAULT_AI_PLAN);
      const u = usageById.get(userId);
      return {
        userId,
        email: cognitoUser ? attr(cognitoUser, "email") : null,
        name: names.get(userId) ?? null,
        isAdmin,
        plan,
        calls: u?.calls ?? 0,
        totalTokens: u ? allTokens(u) : 0,
        capTokens: MONTHLY_TOKEN_CAP[plan],
        costEur: u ? estimateCostEur(u) : 0,
        haiku: modelUsage(byModel.get(userId)?.haiku),
        sonnet: modelUsage(byModel.get(userId)?.sonnet),
        voiceChars: voiceChars.get(userId) ?? 0,
        voiceCapChars: MONTHLY_VOICE_CHARS[plan],
        lastUsedAt: u?.lastUsedAt.toISOString() ?? null,
        signedUpAt: cognitoUser?.UserCreateDate?.toISOString() ?? null,
        suspended: states.suspended.get(userId) ?? null,
        pendingDeletionAt: states.pending.get(userId) ?? null,
      };
    });
    const accounts = users.filter((u) => known.get(u.userId) != null);
    accounts.sort((a, b) => b.costEur - a.costEur || (b.signedUpAt ?? "").localeCompare(a.signedUpAt ?? ""));

    return {
      month,
      months: monthHistory(history, current),
      totals: {
        users: accounts.length,
        calls: users.reduce((s, u) => s + u.calls, 0),
        totalTokens: users.reduce((s, u) => s + u.totalTokens, 0),
        costEur: Math.round(users.reduce((s, u) => s + u.costEur, 0) * 10_000) / 10_000,
        voiceChars: users.reduce((s, u) => s + u.voiceChars, 0),
        haiku: sumModel(users.map((u) => u.haiku)),
        sonnet: sumModel(users.map((u) => u.sonnet)),
      },
      voiceCapChars: this.voice.totalCap(),
      aiCreditSince: aiCreditSince()?.toISOString() ?? null,
      users: accounts,
    };
  }

  /** Suspende una cuenta (no la de un administrador). El motivo solo lo ve el administrador. */
  async suspend(userId: string, reason: string): Promise<void> {
    const admins = await this.listUsers(ListUsersInGroupCommand, { UserPoolId: process.env.COGNITO_USER_POOL_ID, GroupName: "admin" });
    if (admins.some((u) => attr(u, "sub") === userId)) throw new ForbiddenException("No se puede suspender a un administrador");
    await this.accounts.suspend(userId, reason);
  }

  unsuspend(userId: string): Promise<void> {
    return this.accounts.unsuspend(userId);
  }

  /** Las sugerencias de mejora de la app (lo que la IA no pudo representar), de más a menos frecuentes. */
  async suggestions(resolved: boolean): Promise<AppSuggestion[]> {
    const docs = await this.suggestionsModel
      .find({ status: resolved ? { $ne: "open" } : "open" })
      .sort({ count: -1, updatedAt: -1 })
      .limit(200);
    return docs.map((d) => ({
      id: d.id,
      code: d.code,
      count: d.count,
      examples: d.examples,
      status: d.status,
      lastSeenAt: d.updatedAt.toISOString(),
    }));
  }

  async setSuggestionStatus(id: string, status: SuggestionStatus): Promise<void> {
    if (!isValidObjectId(id)) return;
    await this.suggestionsModel.updateOne({ _id: id }, { $set: { status } });
  }

  setPlan(userId: string, plan: AiPlan): Promise<void> {
    return this.settings.setAiPlan(userId, plan);
  }
}
