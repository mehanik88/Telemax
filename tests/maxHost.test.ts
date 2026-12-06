import { describe, expect, it } from 'vitest';
import { isMaxHost } from '../src/max/ca.js';

describe('isMaxHost', () => {
  it('accepts https on MAX/VK hosts and their subdomains', () => {
    for (const u of ['https://i.oneme.ru/i?r=x', 'https://vd12.okcdn.ru/video', 'https://fu.oneme.ru:443/upload', 'https://max.ru/x']) expect(isMaxHost(u)).toBe(true);
  });

  it('refuses plain http, look-alike hosts, LAN/IP addresses and junk', () => {
    for (const u of ['http://i.oneme.ru/i', 'https://oneme.ru.evil.com/', 'https://evilokcdn.ru/', 'https://192.168.1.1/', 'https://localhost/', 'file:///etc/passwd', 'nonsense']) {
      expect(isMaxHost(u)).toBe(false);
    }
  });
});


describe('MAX_HOST_SUFFIXES_EXTRA', () => {
  it('does not trust environment-added domains', async () => {
    const { isMaxHost, extraMaxHostSuffixes } = await import('../src/max/ca.js');
    const env = { MAX_HOST_SUFFIXES_EXTRA: ' newcdn.example , .other.net, not a host, 10, ' };
    expect(extraMaxHostSuffixes(env)).toEqual(['newcdn.example', 'other.net']);
    expect(isMaxHost('https://v1.newcdn.example/x', env)).toBe(false);
    expect(isMaxHost('https://v1.newcdn.example/x', {})).toBe(false);
    expect(isMaxHost('http://v1.newcdn.example/x', env)).toBe(false);
  });
});

describe('MAX_HOST_CHECK', () => {
  it('always enforces', async () => {
    const { maxHostCheckMode } = await import('../src/max/ca.js');
    expect(maxHostCheckMode({})).toBe('enforce');
    expect(maxHostCheckMode({ MAX_HOST_CHECK: '' })).toBe('enforce');
    expect(maxHostCheckMode({ MAX_HOST_CHECK: 'on' })).toBe('enforce');
    expect(maxHostCheckMode({ MAX_HOST_CHECK: ' Enforce ' })).toBe('enforce');
  });
});
