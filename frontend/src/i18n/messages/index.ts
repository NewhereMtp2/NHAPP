import type { Messages } from "../types";
import { account } from "./account";
import { admin } from "./admin";
import { auth } from "./auth";
import { beta } from "./beta";
import { categories } from "./categories";
import { common } from "./common";
import { errors } from "./errors";
import { events } from "./events";
import { home } from "./home";
import { legal } from "./legal";
import { payments } from "./payments";
import { matching } from "./matching";
import { nav } from "./nav";
import { offers } from "./offers";
import { onboarding } from "./onboarding";
import { partner } from "./partner";
import { matchingB3 } from "./matching-b3";
import { porteB } from "./porte-b";
import { publicPages } from "./public";
import { vocab } from "./vocab";
import { wizard } from "./wizard";

/**
 * The whole UI vocabulary, one entry per key, each carrying fr/en/es (ADR-083).
 *
 * Split by domain purely so the files stay readable — the runtime sees one flat map, and a key
 * is global, so prefix it with its domain (`events.*`, `admin.*`) to keep collisions obvious.
 */
export const messages = {
  ...common,
  ...nav,
  ...vocab,
  ...categories,
  ...auth,
  ...account,
  ...events,
  ...offers,
  ...matching,
  ...partner,
  ...admin,
  ...publicPages,
  ...errors,
  ...beta,
  ...home,
  ...onboarding,
  ...porteB,
  ...matchingB3,
  ...wizard,
  ...legal,
  ...payments,
} satisfies Messages;

export type TranslationKey = keyof typeof messages;
