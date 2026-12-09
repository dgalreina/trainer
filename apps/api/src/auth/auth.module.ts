import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { AccountGuard } from "../account/account.guard.js";
import { AccountModule } from "../account/account.module.js";
import { CognitoAuthGuard } from "./cognito-auth.guard.js";

// El orden importa: primero se valida el token (y se sabe quién es) y después se mira si su cuenta está pendiente de borrado.
@Module({
  imports: [AccountModule],
  providers: [
    { provide: APP_GUARD, useClass: CognitoAuthGuard },
    { provide: APP_GUARD, useClass: AccountGuard },
  ],
})
export class AuthModule {}
