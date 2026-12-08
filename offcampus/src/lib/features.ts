// On/off switches for whole features. Turning one off hides it everywhere
// (website and iPhone app, since the app shows the website) but keeps all of
// its code, so it can come back later by flipping the switch to true.

/**
 * "Near me": find students nearby heading back to campus right now, plus
 * airport alerts. Hidden for now (Dec 2026). To bring it back, set this to
 * true and deploy: the "Near me" tab, the "Search near me" airport prompt on
 * Rides, and the /nearby page all come back. Its code lives in app/nearby/
 * and lib/nearby.ts.
 */
export const NEAR_ME_ENABLED = false;
