import { Body, Controller, Delete, ForbiddenException, Get, HttpCode, Post } from "@nestjs/common";
import { type AcceptLegal, acceptLegalSchema, type AccountStatus } from "@trainer/shared";
import { CurrentUser, type AuthUser } from "../auth/current-user.decorator.js";
import { ZodPipe } from "../common/zod.pipe.js";
import { AccountService } from "./account.service.js";
import { AllowPendingDeletion } from "./allow-pending.decorator.js";

@AllowPendingDeletion()
@Controller("me/account")
export class AccountController {
  constructor(private readonly accounts: AccountService) {}

  @Get()
  status(@CurrentUser() user: AuthUser): Promise<AccountStatus> {
    return this.accounts.status(user.userId);
  }

  @Post("consent")
  @HttpCode(200)
  consent(@CurrentUser() user: AuthUser, @Body(new ZodPipe(acceptLegalSchema)) body: AcceptLegal): Promise<AccountStatus> {
    return this.accounts.acceptLegal(user.userId, body.version);
  }

  /** Pide el borrado: la cuenta se borrará dentro de 30 días y hasta entonces se puede recuperar. */
  @Post("deletion")
  @HttpCode(200)
  request(@CurrentUser() user: AuthUser): Promise<AccountStatus> {
    // Un administrador no se borra desde aquí: así nadie se deja el panel sin dueño por un descuido.
    if (user.isAdmin) throw new ForbiddenException("Un administrador no puede borrar su cuenta desde la app");
    return this.accounts.request(user.userId);
  }

  /** Cancela el borrado y devuelve la cuenta a como estaba. */
  @Delete("deletion")
  recover(@CurrentUser() user: AuthUser): Promise<AccountStatus> {
    return this.accounts.recover(user.userId);
  }

  /** Salta el plazo: borra la cuenta ya. Solo si antes se pidió el borrado. */
  @Post("delete-now")
  @HttpCode(204)
  async deleteNow(@CurrentUser() user: AuthUser): Promise<void> {
    await this.accounts.deleteNow(user.userId);
  }
}
