import { initializeApp } from "firebase-admin/app";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { defineSecret } from "firebase-functions/params";
import { logger } from "firebase-functions";
import { runMissingFlyerCheck } from "./hlidac-listecku.js";

initializeApp();
const db = getFirestore();

const resendApiKey = defineSecret("RESEND_API_KEY");
const resendFrom = defineSecret("RESEND_FROM");
const fallbackMailTo = defineSecret("FALLBACK_MAIL_TO");

export const hlidacChybejicichListecku = onSchedule(
  {
    schedule: "0 1 * * *",
    timeZone: "Europe/Prague",
    region: "europe-west1",
    secrets: [resendApiKey, resendFrom, fallbackMailTo]
  },
  async () => {
    const result = await runMissingFlyerCheck({
      db,
      serverTimestamp: () => FieldValue.serverTimestamp(),
      resendApiKey: resendApiKey.value(),
      resendFrom: resendFrom.value(),
      fallbackMailTo: fallbackMailTo.value()
    });
    logger.info("Hlídač chybějících lístečků dokončen", result);
  }
);
