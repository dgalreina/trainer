import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { PhotosModule } from "../photos/photos.module.js";
import { AccountController } from "./account.controller.js";
import { AccountDeletionDoc, AccountDeletionSchema, AccountSuspensionDoc, AccountSuspensionSchema } from "./account.schema.js";
import { AccountService } from "./account.service.js";

@Module({
  imports: [PhotosModule, MongooseModule.forFeature([
      { name: AccountDeletionDoc.name, schema: AccountDeletionSchema },
      { name: AccountSuspensionDoc.name, schema: AccountSuspensionSchema },
    ])],
  controllers: [AccountController],
  providers: [AccountService],
  exports: [AccountService],
})
export class AccountModule {}
