// Tests of plan-remote_access, batch login: LoginBlock spec, with a clock that the test sets.
import { beforeEach, describe, expect, it } from 'vitest';
import { LoginBlock } from './login-block.js';

const MINUTE = 60_000;

let time: number;
let block: LoginBlock;

beforeEach(() => {
  time = Date.parse('2026-12-25T10:00:00Z');
  block = new LoginBlock({ now: () => time });
});

const fail = (address: string, times: number) => {
  for (let index = 0; index < times; index += 1) block.count(address);
};

describe('LoginBlock', () => {
  // plan-remote_access/REQ-29
  it('blocks an address at the 5th attempt, not at the 4th, and no other address', () => {
    fail('203.0.113.7', 4);
    expect(block.isBlocked('203.0.113.7')).toBe(false);
    fail('203.0.113.7', 1);
    expect(block.isBlocked('203.0.113.7')).toBe(true);
    expect(block.isBlocked('203.0.113.8')).toBe(false);
  });

  // plan-remote_access/REQ-29
  it('blocks for 15 minutes from the 5th attempt, then counts again from zero', () => {
    fail('203.0.113.7', 4);
    time += 10 * MINUTE;
    fail('203.0.113.7', 1);
    time += 15 * MINUTE - 1000;
    expect(block.isBlocked('203.0.113.7')).toBe(true);
    time += 2000;
    expect(block.isBlocked('203.0.113.7')).toBe(false);
    fail('203.0.113.7', 4);
    expect(block.isBlocked('203.0.113.7')).toBe(false);
    fail('203.0.113.7', 1);
    expect(block.isBlocked('203.0.113.7')).toBe(true);
  });

  // plan-remote_access/REQ-29
  it('counts only the attempts of the last 15 minutes', () => {
    fail('203.0.113.7', 2);
    time += 8 * MINUTE;
    fail('203.0.113.7', 2);
    time += 8 * MINUTE;
    fail('203.0.113.7', 2);
    expect(block.isBlocked('203.0.113.7'), '4 attempts in the last 15 minutes').toBe(false);
    fail('203.0.113.7', 1);
    expect(block.isBlocked('203.0.113.7'), '5 attempts in the last 15 minutes').toBe(true);
  });

  // plan-remote_access/REQ-29: decision "Login block", /64 network
  it.each([
    ['2001:db8:1:2::1', '2001:db8:1:2:ffff:ffff:ffff:ffff', true],
    ['2001:db8:1:2::1', '2001:0DB8:0001:0002:0:0:0:9', true],
    ['2001:db8::1', '2001:db8:0:0:1::', true],
    ['fe80::1%en0', 'fe80::2%eth1', true],
    ['2001:db8:1:2::1', '2001:db8:1:3::1', false],
    ['2001:db8::1', '2001:db8:0:1::1', false],
    ['::1', '1::1', false],
  ])('IPv6: %s and %s in the same network: %s', (first, second, same) => {
    fail(first, 5);
    expect(block.isBlocked(first)).toBe(true);
    expect(block.isBlocked(second)).toBe(same);
  });

  // plan-remote_access/REQ-29
  it('adds the attempts of different addresses of one /64 network', () => {
    for (let index = 1; index <= 5; index += 1) block.count(`2001:db8:1:2:${index}::${index}`);
    expect(block.isBlocked('2001:db8:1:2::99')).toBe(true);
  });

  // plan-remote_access/REQ-29: an IPv4 address written in IPv6 form
  it('counts an IPv4 address in IPv6 form as the IPv4 address, not as one shared network', () => {
    fail('::ffff:203.0.113.7', 3);
    fail('203.0.113.7', 2);
    expect(block.isBlocked('203.0.113.7')).toBe(true);
    expect(block.isBlocked('::ffff:203.0.113.7')).toBe(true);
    expect(block.isBlocked('::FFFF:203.0.113.7')).toBe(true);
    expect(block.isBlocked('::ffff:203.0.113.8')).toBe(false);
  });

  // spec LoginBlock: clear
  it('clear() forgets the attempts and the block of that network only', () => {
    fail('203.0.113.7', 4);
    block.clear('203.0.113.7');
    fail('203.0.113.7', 4);
    expect(block.isBlocked('203.0.113.7')).toBe(false);
    fail('203.0.113.7', 1);
    fail('203.0.113.8', 5);
    block.clear('::ffff:203.0.113.7');
    expect(block.isBlocked('203.0.113.7')).toBe(false);
    expect(block.isBlocked('203.0.113.8')).toBe(true);
  });

  // spec LoginBlock: at most 10,000 networks
  it('removes the oldest network when a further one passes 10,000', () => {
    const address = (index: number) => `10.${index >> 16}.${(index >> 8) & 255}.${index & 255}`;
    fail(address(0), 5);
    fail(address(1), 5);
    for (let index = 2; index < 10_000; index += 1) block.count(address(index));
    expect(block.isBlocked(address(0))).toBe(true);
    block.count(address(10_000));
    expect(block.isBlocked(address(0))).toBe(false);
    expect(block.isBlocked(address(1))).toBe(true);
  });
});
