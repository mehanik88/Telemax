import { OPCODES } from '../max/opcodes.js';

export function validOwnerId(id: string): boolean {
  return /^[1-9]\d{0,15}$/.test(id) && Number.isSafeInteger(Number(id));
}

export function allowTelegramUpdate(owner: string, group: string, actor?: number, chat?: number, type?: string): boolean {
  if (!validOwnerId(owner) || String(actor) !== owner) return false;
  return String(chat) === group || (type === 'private' && String(chat) === owner);
}

// Fail closed for unknown protocol operations. Login/logout are session management, not messaging.
const readOperations = new Set<number>([
  OPCODES.PING, OPCODES.INIT, OPCODES.START_AUTH, OPCODES.CHECK_CODE, OPCODES.CHECK_PASSWORD,
  OPCODES.LOGIN, OPCODES.LOGOUT, OPCODES.CONTACT_INFO, OPCODES.CONTACT_INFO_BY_PHONE,
  OPCODES.PUBLIC_SEARCH, OPCODES.CONTACT_SEARCH, OPCODES.CHAT_HISTORY, OPCODES.CHATS_LIST,
  OPCODES.CHAT_INFO, OPCODES.LINK_INFO, OPCODES.MSG_GET, OPCODES.MSG_GET_REACTIONS,
  OPCODES.FILE_DOWNLOAD, OPCODES.VIDEO_PLAY, OPCODES.VOTERS_LIST_BY_ANSWER,
]);
export function allowsMaxOperation(opcode: number, readOnly: boolean): boolean {
  return !readOnly || readOperations.has(opcode);
}
