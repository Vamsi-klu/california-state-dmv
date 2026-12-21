import { addDays } from './engine'

const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n')

/** A calendar file with one event a day and an alert, in the phone's own time zone. */
export const reminderFile = (firstDay: string, count: number, time: string, url: string, stamp = new Date()): string => {
  const [h, m] = time.split(':').map(Number)
  const at = (iso: string, mins: number) => {
    const total = h * 60 + m + mins
    const day = addDays(iso, Math.floor(total / 1440))
    const t = total % 1440
    return `${day.replace(/-/g, '')}T${String(Math.floor(t / 60)).padStart(2, '0')}${String(t % 60).padStart(2, '0')}00`
  }
  const dtstamp = stamp.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '')
  const events = Array.from({ length: count }, (_, i) => {
    const day = addDays(firstDay, i)
    return [
      'BEGIN:VEVENT', `UID:permit-road-trip-${day}@california-state-dmv`, `DTSTAMP:${dtstamp}`,
      `DTSTART:${at(day, 0)}`, `DTEND:${at(day, 15)}`,
      `SUMMARY:${esc('Permit practice: just 4 questions')}`,
      `DESCRIPTION:${esc(`Two minutes counts. Open ${url}`)}`, `URL:${url}`,
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:PT0M', `DESCRIPTION:${esc('Permit practice: just 4 questions')}`, 'END:VALARM',
      'END:VEVENT',
    ].join('\r\n')
  })
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Permit Road Trip//EN', 'CALSCALE:GREGORIAN', ...events, 'END:VCALENDAR', ''].join('\r\n')
}
