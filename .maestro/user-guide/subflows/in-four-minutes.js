// Clock time four minutes from now, for the Android time dialog (12- or 24-hour).
// The emulator and Maestro share the runner's time zone.
const d = new Date(Date.now() + 4 * 60 * 1000);
const h = d.getHours();
output.ampm = h < 12 ? 'AM' : 'PM';
output.hour12 = String(h % 12 === 0 ? 12 : h % 12);
output.hour24 = String(h);
output.minute = (d.getMinutes() < 10 ? '0' : '') + d.getMinutes();
