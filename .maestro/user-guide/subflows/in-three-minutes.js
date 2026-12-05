// Clock time three minutes from now, for the Android time dialog (12-hour, English).
// The emulator and Maestro share the runner's time zone.
const d = new Date(Date.now() + 3 * 60 * 1000);
const h = d.getHours();
output.ampm = h < 12 ? 'AM' : 'PM';
output.hour = String(h % 12 === 0 ? 12 : h % 12);
output.minute = (d.getMinutes() < 10 ? '0' : '') + d.getMinutes();
