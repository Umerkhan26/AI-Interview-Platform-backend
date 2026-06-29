const formatIcsDate = (date) => new Date(date).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

const escapeIcs = (text) => String(text || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');

const buildCalendarInvite = ({
  uid,
  title,
  description,
  start,
  end,
  organizerEmail,
  organizerName,
  attendeeEmail,
  attendeeName,
}) => {
  const now = formatIcsDate(new Date());
  const dtStart = formatIcsDate(start);
  const dtEnd = formatIcsDate(end);

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//AI Interview Platform//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:REQUEST',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${now}`,
    `DTSTART:${dtStart}`,
    `DTEND:${dtEnd}`,
    `SUMMARY:${escapeIcs(title)}`,
    `DESCRIPTION:${escapeIcs(description)}`,
    organizerEmail ? `ORGANIZER;CN=${escapeIcs(organizerName || 'Organizer')}:mailto:${organizerEmail}` : '',
    attendeeEmail ? `ATTENDEE;CN=${escapeIcs(attendeeName || 'Attendee')};RSVP=TRUE:mailto:${attendeeEmail}` : '',
    'END:VEVENT',
    'END:VCALENDAR',
  ].filter(Boolean).join('\r\n');
};

module.exports = { buildCalendarInvite };
