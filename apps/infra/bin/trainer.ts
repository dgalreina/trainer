import { App } from "aws-cdk-lib";
import { TrainerStack } from "../lib/trainer-stack";

const app = new App();

new TrainerStack(app, "TrainerStack", {
  // Región UE para todo lo que guarde datos (ver CLAUDE.md).
  env: { account: process.env.CDK_DEFAULT_ACCOUNT, region: "eu-west-1" },
  userPoolId: "eu-west-1_9OsHE2dsk",
  userPoolClientId: "29oe7bgkhb9bo5b0i3b91fbl6d",
  corsOrigins: ["https://dgalreina.github.io", "http://localhost:8081"],
  mongoUriParam: "/trainer/mongodb-uri",
  anthropicKeyParam: "/trainer/anthropic-api-key",
  googleTtsKeyParam: "/trainer/google-tts-api-key",
  vapidPrivateKeyParam: "/trainer/vapid-private-key",
  // La pública no es secreta: la app la lleva en `config.ts` y tienen que coincidir.
  vapidPublicKey: "BHFTnUht0XcuXecZ9zY8Ep-jOmTsMEL5qN5_DaAK5gnVG_EMNuPeW8WriWZ81I4dPE189A0Rtqtq75BiL3HWOY0",
  alertEmail: "dgalreina@gmail.com",
  monthlyBudgetUsd: 10,
});
