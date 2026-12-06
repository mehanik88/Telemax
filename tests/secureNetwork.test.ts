import { describe, expect, it } from 'vitest';
import { isPublicAddress } from '../src/security/network.js';
describe('public network address policy', () => {
  it('rejects private, loopback, link-local, metadata and mapped addresses', () => {
    for (const ip of ['127.0.0.1','10.1.2.3','169.254.169.254','192.168.0.1','172.16.0.1','100.64.0.1','::1','::ffff:127.0.0.1','fc00::1','fe80::1','2001:db8::1','not-ip']) expect(isPublicAddress(ip)).toBe(false);
  });
  it('allows ordinary public IPv4 and IPv6', () => {
    expect(isPublicAddress('8.8.8.8')).toBe(true);
    expect(isPublicAddress('2606:4700:4700::1111')).toBe(true);
  });
});
