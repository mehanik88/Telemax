import { describe, expect, it } from 'vitest';
import { containsConfidential } from '../src/security/confidential.js';
describe('confidential relay filter', () => {
  it('blocks login texts, nested quotes, and bare numeric codes', () => {
    for (const v of ['Код подтверждения: 123456','Your login code is 123456','123456',{link:{message:{text:'Никому не сообщайте код'}}}]) expect(containsConfidential(v)).toBe(true);
  });
  it('does not block ordinary text or identifiers alone', () => {
    expect(containsConfidential({id:'123456',text:'Привет, как дела?'})).toBe(false);
  });
});
