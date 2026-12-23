/** Opens a point in the navigator of the phone: any map app on Android, Google Maps elsewhere */
export const openExternalNavigation = (lat: number, lng: number, label?: string) => {
  if (typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent)) {
    window.location.href = `geo:${lat},${lng}?q=${lat},${lng}${label ? `(${encodeURIComponent(label)})` : ''}`;
    return;
  }
  window.open(`https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`, '_blank');
};
