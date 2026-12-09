import { type CanActivate, type ExecutionContext, ForbiddenException, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { ACCOUNT_PENDING_CODE, ACCOUNT_SUSPENDED_CODE } from "@trainer/shared";
import type { Request } from "express";
import type { AuthUser } from "../auth/current-user.decorator.js";
import { AccountService } from "./account.service.js";
import { ALLOW_PENDING_KEY } from "./allow-pending.decorator.js";

/**
 * Guard global que va después del de Cognito. Una cuenta suspendida por un administrador no puede hacer nada. Una que ha
 * pedido borrarse solo puede ver su estado, recuperarla o borrarla ya: todo lo demás (datos, IA, amigos…) da 403 hasta
 * que la recupere.
 */
@Injectable()
export class AccountGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly accounts: AccountService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const user = context.switchToHttp().getRequest<Request & { user?: AuthUser }>().user;
    // Sin usuario es una ruta pública.
    if (!user) return true;
    // Las rutas de la cuenta se dejan pasar siempre: ahí la app se entera de lo que le pasa (y el servicio decide qué puede hacer).
    if (this.reflector.getAllAndOverride<boolean>(ALLOW_PENDING_KEY, [context.getHandler(), context.getClass()])) return true;
    if (await this.accounts.isSuspended(user.userId)) throw new ForbiddenException({ message: "Tu cuenta está suspendida", code: ACCOUNT_SUSPENDED_CODE });
    const deleteAt = await this.accounts.pendingDeleteAt(user.userId);
    if (deleteAt) throw new ForbiddenException({ message: "Tu cuenta está pendiente de borrado", code: ACCOUNT_PENDING_CODE, deleteAt: deleteAt.toISOString() });
    return true;
  }
}
