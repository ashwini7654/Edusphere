import crypto from "node:crypto";

export interface OutboxEmail {
  id: string;
  to: string;
  subject: string;
  body: string;
  template: "enrollment" | "grade" | "deadline" | "payment_receipt";
  queuedAt: string;
}

export interface CalendarInviteInput {
  title: string;
  description: string;
  startIso: string;
  endIso: string;
  organizerEmail?: string;
}

function toIcsTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    throw new Error(`Invalid date for calendar invite: ${iso}`);
  }
  return date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}

function escapeIcsText(text: string): string {
  return text.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");
}

export class EmailCalendarSandbox {
  public readonly outbox: OutboxEmail[] = [];

  queueEmail(input: Omit<OutboxEmail, "id" | "queuedAt">): OutboxEmail {
    const email: OutboxEmail = {
      id: `mail-${crypto.randomUUID().slice(0, 8)}`,
      ...input,
      queuedAt: new Date().toISOString(),
    };
    this.outbox.push(email);
    return email;
  }

  generateIcsInvite(input: CalendarInviteInput): {
    filename: string;
    contentType: "text/calendar";
    ics: string;
  } {
    const uid = `${crypto.randomUUID()}@edusphere.local`;
    const dtStamp = toIcsTimestamp(new Date().toISOString());
    const dtStart = toIcsTimestamp(input.startIso);
    const dtEnd = toIcsTimestamp(input.endIso);
    const organizer = input.organizerEmail ?? "noreply@edusphere.local";

    const lines = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//EduSphere//Learning Platform//EN",
      "CALSCALE:GREGORIAN",
      "METHOD:PUBLISH",
      "BEGIN:VEVENT",
      `UID:${uid}`,
      `DTSTAMP:${dtStamp}`,
      `DTSTART:${dtStart}`,
      `DTEND:${dtEnd}`,
      `ORGANIZER:mailto:${organizer}`,
      `SUMMARY:${escapeIcsText(input.title)}`,
      `DESCRIPTION:${escapeIcsText(input.description)}`,
      "END:VEVENT",
      "END:VCALENDAR",
    ];

    return {
      filename: "edusphere-event.ics",
      contentType: "text/calendar",
      ics: lines.join("\r\n"),
    };
  }
}
