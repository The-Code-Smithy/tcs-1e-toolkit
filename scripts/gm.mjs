/* With several GMs connected, only one of them should write automatic changes, or they happen twice. */

/** True on the one client that writes: the active GM. */
export const isActiveGM = () => game.user.isGM && (!game.users.activeGM || game.users.activeGM.id === game.user.id);
