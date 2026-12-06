export interface SortableChatMessage {
  id: string;
  sender: string;
  senderUid?: string;
  text: string;
  timestamp: string;
  createdAtMs?: number;
  type?: 'text' | 'image' | 'document' | 'audio' | 'poll';
  isEdited?: boolean;
  isForwarded?: boolean;
  readBy?: string[];
}

/**
 * Parses legacy localized time strings like "09:15 AM", "10:05 PM", or "14:30"
 * into minutes since midnight so legacy messages without createdAtMs still sort sensibly.
 */
export function parseLegacyTimeToMinutes(ts?: string): number {
  if (!ts || typeof ts !== 'string') return 0;
  const match = ts.trim().match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i);
  if (!match) return 0;
  let hours = parseInt(match[1], 10);
  const minutes = parseInt(match[2], 10);
  const meridiem = match[3]?.toUpperCase();

  if (meridiem === 'AM') {
    if (hours === 12) hours = 0;
  } else if (meridiem === 'PM') {
    if (hours !== 12) hours += 12;
  }

  return hours * 60 + minutes;
}

/**
 * Chronologically sorts group chat messages using numeric createdAtMs.
 * Legacy messages without createdAtMs are ordered before timestamped messages
 * using parsed 24-hour time fallback, with deterministic ID tie-breaking.
 */
export function sortMessagesChronologically<T extends SortableChatMessage>(messages: T[]): T[] {
  return [...messages].sort((a, b) => {
    const aHasMs = typeof a.createdAtMs === 'number' && Number.isFinite(a.createdAtMs);
    const bHasMs = typeof b.createdAtMs === 'number' && Number.isFinite(b.createdAtMs);

    if (aHasMs && bHasMs) {
      if (a.createdAtMs !== b.createdAtMs) {
        return (a.createdAtMs as number) - (b.createdAtMs as number);
      }
      return a.id.localeCompare(b.id);
    }

    // Legacy messages (no createdAtMs) sort before newly timestamped messages
    if (aHasMs !== bHasMs) {
      return aHasMs ? 1 : -1;
    }

    const aMins = parseLegacyTimeToMinutes(a.timestamp);
    const bMins = parseLegacyTimeToMinutes(b.timestamp);
    if (aMins !== bMins) return aMins - bMins;
    return a.id.localeCompare(b.id);
  });
}

/**
 * Returns whether the signed-in user can edit a message's content.
 * Only the original verified author can edit text messages.
 */
export function canEditChatMessage(
  msg: SortableChatMessage,
  currentUid?: string | null
): boolean {
  if (!currentUid || !msg.senderUid) return false;
  const isText = !msg.type || msg.type === 'text';
  return isText && msg.senderUid === currentUid;
}

/**
 * Returns whether the signed-in user can delete a message.
 * Original authors can delete their own messages; group hosts can moderate any message.
 */
export function canDeleteChatMessage(
  msg: SortableChatMessage,
  currentUid?: string | null,
  isHost = false
): boolean {
  if (isHost) return true;
  if (!currentUid || !msg.senderUid) return false;
  return msg.senderUid === currentUid;
}

/**
 * Computes actual recipient read status for a sent message.
 * Excludes the sender's own UID so blue double-checkmarks appear only when
 * at least one OTHER group member has read the message.
 */
export function getMessageReadReceiptInfo(
  msg: SortableChatMessage,
  senderUid?: string | null
): { seenByOthersCount: number; isSeenByAnyRecipient: boolean } {
  const readers = Array.isArray(msg.readBy) ? msg.readBy : [];
  const effectiveSenderUid = msg.senderUid || senderUid || '';
  const uniqueOtherReaders = new Set(
    readers.filter((uid) => typeof uid === 'string' && uid.length > 0 && uid !== effectiveSenderUid)
  );
  return {
    seenByOthersCount: uniqueOtherReaders.size,
    isSeenByAnyRecipient: uniqueOtherReaders.size > 0,
  };
}

/**
 * Identifies unread incoming messages from other group members that should
 * have the current user's UID appended to readBy.
 */
export function getUnreadIncomingMessageIds(
  messages: SortableChatMessage[],
  currentUid: string,
  currentUserName: string,
  alreadyMarkedIds: Set<string>
): string[] {
  if (!currentUid) return [];
  const unreadIds: string[] = [];

  for (const msg of messages) {
    if (alreadyMarkedIds.has(msg.id)) continue;
    if (msg.sender === 'Zilla System') continue;
    const isOwnMessage = msg.senderUid
      ? msg.senderUid === currentUid
      : msg.sender === currentUserName;
    if (isOwnMessage) continue;

    const readers = Array.isArray(msg.readBy) ? msg.readBy : [];
    if (!readers.includes(currentUid)) {
      unreadIds.push(msg.id);
    }
  }

  return unreadIds;
}

export function formatAudioDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs < 10 ? '0' + secs : secs}`;
}

export function pickSupportedAudioMimeType(): string {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return '';
  }
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
    'audio/ogg',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return '';
}
