import { describe, expect, it } from 'vitest';
import { allowTelegramUpdate, allowsMaxOperation, validOwnerId } from '../src/security/policy.js';
import { OPCODES } from '../src/max/opcodes.js';
describe('secure tenant policy', () => {
  it('only accepts owner in own group or private chat', () => {
    expect(allowTelegramUpdate('123','-10099',123,-10099,'supergroup')).toBe(true);
    expect(allowTelegramUpdate('123','-10099',123,123,'private')).toBe(true);
    expect(allowTelegramUpdate('123','-10099',456,-10099,'supergroup')).toBe(false);
    expect(allowTelegramUpdate('123','-10099',123,-10088,'supergroup')).toBe(false);
    expect(allowTelegramUpdate('123','-10099',123)).toBe(false);
    expect(validOwnerId('')).toBe(false);
  });
  it('denies writes and unknown protocol operations in read only mode', () => {
    for (const op of [OPCODES.MSG_SEND, OPCODES.MSG_EDIT, OPCODES.MSG_DELETE, OPCODES.MSG_REACTION, OPCODES.CHAT_JOIN, OPCODES.FILE_UPLOAD, 65535]) {
      expect(allowsMaxOperation(op,true)).toBe(false);
      expect(allowsMaxOperation(op,false)).toBe(true);
    }
    for (const op of [OPCODES.LOGIN, OPCODES.CHAT_HISTORY, OPCODES.FILE_DOWNLOAD, OPCODES.PING]) expect(allowsMaxOperation(op,true)).toBe(true);
  });
});
