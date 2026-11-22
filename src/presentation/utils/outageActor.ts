import { AppUser, PowerOutage } from '../../domain/entities/Generator';

/**
 * Extracts a clean display name from an actor reference (explicit name, "Name <email>", or user directory lookup).
 */
export function resolveOutageActorName(
  explicitName?: string | null,
  rawEmailOrLabel?: string | null,
  userId?: string | null,
  appUsers: AppUser[] = [],
  fallback: string | null = 'Operador'
): string | null {
  const cleanExplicit = (explicitName || '').trim();
  if (cleanExplicit) return cleanExplicit;

  const raw = (rawEmailOrLabel || '').trim();
  if (raw) {
    const angleMatch = raw.match(/^([^<]+)<([^>]+)>$/);
    if (angleMatch) {
      const parsedName = angleMatch[1].trim();
      if (parsedName) return parsedName;
      const parsedEmail = angleMatch[2].trim().toLowerCase();
      const matched = appUsers.find(u => u.email.toLowerCase() === parsedEmail);
      if (matched?.fullName) return matched.fullName;
      return parsedEmail;
    }

    const normalized = raw.toLowerCase();
    const matchedByEmail = appUsers.find(u => u.email.toLowerCase() === normalized);
    if (matchedByEmail?.fullName) return matchedByEmail.fullName;

    return raw;
  }

  if (userId) {
    const matchedById = appUsers.find(u => u.id === userId);
    if (matchedById?.fullName) return matchedById.fullName;
  }

  return fallback;
}

/**
 * Returns the operator or supervisor name who notified the start of a power outage.
 */
export function getOutageStartedBy(
  outage: Pick<PowerOutage, 'startedByName' | 'userEmail' | 'userId'>,
  appUsers: AppUser[] = []
): string {
  return (
    resolveOutageActorName(outage.startedByName, outage.userEmail, outage.userId, appUsers, 'Operador') ||
    'Operador'
  );
}

/**
 * Returns the operator or supervisor name who notified the end of a power outage, if recorded.
 */
export function getOutageEndedBy(
  outage: Pick<PowerOutage, 'endedByName' | 'endedByEmail' | 'endedByUserId' | 'endTime'>,
  appUsers: AppUser[] = []
): string | null {
  if (!outage.endTime) return null;
  return resolveOutageActorName(
    outage.endedByName,
    outage.endedByEmail,
    outage.endedByUserId,
    appUsers,
    null
  );
}
