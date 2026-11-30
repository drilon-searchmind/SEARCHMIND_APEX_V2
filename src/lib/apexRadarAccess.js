/**
 * When false, Apex Radar is hidden from home rail / topbar menus.
 * Direct `/apex-radar` URLs still work for users who canAccessApexRadar.
 */
export const APEX_RADAR_SHOW_IN_MENU = false;

/**
 * Apex Radar: admins and internal (non-external) users only.
 * External users are redirected away unless they are admins (edge case).
 */
export function canAccessApexRadar(user) {
    if (!user) return false;
    return Boolean(user.isAdmin || !user.isExternal);
}

/** Home rail + topbar menu visibility (off while APEX_RADAR_SHOW_IN_MENU is false). */
export function canShowApexRadarInMenu(user) {
    return APEX_RADAR_SHOW_IN_MENU && canAccessApexRadar(user);
}

export function isApexRadarAdmin(user) {
    return Boolean(user?.isAdmin);
}
