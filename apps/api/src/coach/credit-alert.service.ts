import { Injectable, OnModuleInit } from "@nestjs/common";
import { PhotosService } from "../photos/photos.service.js";
import { onAiCreditProblem } from "./anthropic.js";

const REMIND_EVERY_MS = 6 * 60 * 60 * 1000;

/** Avisa a los administradores (aviso al móvil) cuando Anthropic rechaza por falta de saldo; como mucho uno cada 6 h. */
@Injectable()
export class CreditAlertService implements OnModuleInit {
  constructor(private readonly photos: PhotosService) {}

  onModuleInit(): void {
    onAiCreditProblem(() => {
      void this.photos.notifyAdmins("Entrenador sin saldo", "Anthropic rechaza las llamadas: añade saldo para que vuelva la IA", "ai-credit", REMIND_EVERY_MS);
    });
  }
}
