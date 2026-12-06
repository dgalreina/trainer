import { Body, Controller, Delete, Get, Put } from "@nestjs/common";
import { type MyPhoto, type UploadPhoto, uploadPhotoSchema } from "@trainer/shared";
import { CurrentUser, type AuthUser } from "../auth/current-user.decorator.js";
import { ZodPipe } from "../common/zod.pipe.js";
import { PhotosService } from "./photos.service.js";

/** Mi foto de perfil. Lo que se sube espera la validación del administrador antes de que la vean mis amigos. */
@Controller("me/photo")
export class PhotosController {
  constructor(private readonly photos: PhotosService) {}

  @Get()
  mine(@CurrentUser() user: AuthUser): Promise<MyPhoto> {
    return this.photos.mine(user.userId);
  }

  @Put()
  upload(@CurrentUser() user: AuthUser, @Body(new ZodPipe(uploadPhotoSchema)) body: UploadPhoto): Promise<MyPhoto> {
    return this.photos.upload(user.userId, body.image);
  }

  @Delete()
  remove(@CurrentUser() user: AuthUser): Promise<MyPhoto> {
    return this.photos.remove(user.userId);
  }
}
