import { BlockList, isIP } from 'node:net';
import { lookup, type LookupAddress } from 'node:dns';

// Refuse local, private, reserved and special-purpose destinations at DNS resolution.
const blocked = new BlockList();
for (const [address, bits] of [['0.0.0.0',8],['10.0.0.0',8],['100.64.0.0',10],['127.0.0.0',8],['169.254.0.0',16],['172.16.0.0',12],['192.0.0.0',24],['192.0.2.0',24],['192.168.0.0',16],['198.18.0.0',15],['198.51.100.0',24],['203.0.113.0',24],['224.0.0.0',3]] as const) blocked.addSubnet(address,bits,'ipv4');
const globalV6 = new BlockList();
globalV6.addSubnet('2000::',3,'ipv6');
for (const [address,bits] of [['2001:db8::',32],['2001::',23],['2002::',16]] as const) blocked.addSubnet(address,bits,'ipv6');
export function isPublicAddress(address: string): boolean {
  const family = isIP(address);
  return family === 4 ? !blocked.check(address,'ipv4') : family === 6 && globalV6.check(address,'ipv6') && !blocked.check(address,'ipv6');
}

// Resolve once, pass only vetted numeric addresses to the socket connector.
export const publicLookup: typeof lookup = ((hostname: string, options: number | { family?: number; all?: boolean; hints?: number }, cb: (...args: any[]) => void) => {
  const opts = typeof options === 'number' ? { family: options } : options;
  lookup(hostname, { ...opts, all: true }, (err, addresses: LookupAddress[]) => {
    if (err) return cb(err);
    const safe = addresses.filter(a => isPublicAddress(a.address));
    if (!safe.length || safe.length !== addresses.length) return cb(new Error('Non-public network destination refused'));
    if (opts.all) return cb(null,safe);
    return cb(null,safe[0]!.address,safe[0]!.family);
  });
}) as typeof lookup;
