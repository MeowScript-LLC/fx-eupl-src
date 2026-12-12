// Release facts of the browser simulator (/wled/simulator/, /wled/embed/, /wled/card/ and the demo on
// the product page). scripts/sim-source-gate.mjs fails the build until the source is public at this tag.
export const SIM_DRAFT = false; // live since the go-live commit
export const SOURCE_REPO = 'https://github.com/MeowScript-LLC/fx-eupl-src';
export const SOURCE_TAG = 'web-simulator-1.0.1';
export const SOURCE_URL = `${SOURCE_REPO}/tree/${SOURCE_TAG}`;
export const WASM_SHA256 = '97a8e0a1c004ee8d60ca66403a6dd35cd9a77227373960fe2acfe2a0918432d8';
/** Languages that have a full, natively written copy file. A page is built only for these. */
export const SIM_LOCALES = ['en'];
