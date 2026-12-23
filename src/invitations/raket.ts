// Buyers who arrive from a Raket.ph purchase pay by giving their Raket order number instead of scanning the QR.
const KEY = 'jlc_raket';
export const markRaket = () => { try { localStorage.setItem(KEY, '1'); } catch { /* private mode: they can still pay by QR */ } };
export const fromRaket = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };
