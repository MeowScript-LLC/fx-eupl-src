// Copy of the simulator pages per language. A language is added here and in SIM_LOCALES (release.mjs)
// together, with a natively written file that has every key of en.mjs (tests/sim.test.mjs checks it).
// Rollout: en (US, CA, GB, AU, IN) first, then de, then es, fr, pt-br, zh-hans. nl and pl need the
// site-wide locale first (src/lib/i18n). No page is built for a language without its own copy.
import * as en from './copy.en.mjs';
import { SIM_LOCALES } from './release.mjs';
const COPY = { en };
export const simCopy = (lang = 'en') => COPY[lang] ?? null;
export const simLocales = () => SIM_LOCALES.filter((l) => COPY[l]);
