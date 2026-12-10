import http from 'node:http';
import net from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ProcessFacts } from './process-reader.js';
import { ProcessTerminator, type ProcessTerminatorDeps } from './process-terminator.js';
import { APP, fakeClaude, server } from './processes-test-support.js';

// Unit tests of the Windows rules of the ProcessTerminator spec, plan-windows_native/REQ-15:
// fakes stand in for the reader, the signal call and the shutdown request.
const OWN = 10;
const OTHER = 20;
const TEST = 30;
const FAKE_CLI = 40;
const FACTS: ProcessFacts[] = [server(OWN), server(OTHER), server(TEST, { markers: { testServer: true } }), fakeClaude(FAKE_CLI, 999)];
const startOf = (pid: number) => FACTS.find((fact) => fact.pid === pid)!.startedAt;

function terminatorWith(options: {
  platform?: NodeJS.Platform;
  ports?: Map<number, number[]> | 'no reader method';
  shutdownAccepted?: boolean;
  running?: () => boolean;
  requestShutdown?: ProcessTerminatorDeps['requestShutdown'] | 'default';
}) {
  const readListeningPorts = vi.fn(async (_pids: Iterable<number>) =>
    options.ports instanceof Map ? options.ports : new Map<number, number[]>());
  const isRunning = vi.fn(async (_pid: number, _startTicks: string) => (options.running ?? (() => false))());
  const signal = vi.fn((_pid: number, _name: NodeJS.Signals) => {});
  const requestShutdown = vi.fn(async (_port: number) => options.shutdownAccepted ?? true);
  const reader: ProcessTerminatorDeps['reader'] = options.ports === 'no reader method'
    ? { readProcesses: async () => FACTS, isRunning }
    : { readProcesses: async () => FACTS, isRunning, readListeningPorts };
  const deps: ProcessTerminatorDeps = {
    reader,
    registry: { list: () => [] },
    ownPid: OWN,
    appName: APP,
    signal,
    platform: options.platform ?? 'win32',
    endTimeoutMs: 300,
    sessionEndTimeoutMs: 300,
    pollMs: 10,
  };
  if (options.requestShutdown !== 'default') deps.requestShutdown = options.requestShutdown ?? requestShutdown;
  return { terminator: new ProcessTerminator(deps), signal, requestShutdown, isRunning };
}

const portsOf = (entries: Array<[number, number[]]>) => new Map(entries);

describe('plan-windows_native/REQ-15 Terminate of another server on Windows', () => {
  it('an app server with a port gets the shutdown request on its lowest port and no signal, then "ended" when it ends', async () => {
    const { terminator, signal, requestShutdown } = terminatorWith({ ports: portsOf([[OTHER, [4002, 5000]]]) });
    const result = await terminator.terminate(OTHER, startOf(OTHER));
    expect(result.outcome).toBe('ended');
    expect(result.afterAnswer).toBeUndefined();
    expect(requestShutdown).toHaveBeenCalledTimes(1);
    expect(requestShutdown).toHaveBeenCalledWith(4002);
    expect(signal).not.toHaveBeenCalled();
  });

  it('a test server with a port also gets the shutdown request', async () => {
    const { terminator, signal, requestShutdown } = terminatorWith({ ports: portsOf([[TEST, [3100]]]) });
    expect((await terminator.terminate(TEST, startOf(TEST))).outcome).toBe('ended');
    expect(requestShutdown).toHaveBeenCalledWith(3100);
    expect(signal).not.toHaveBeenCalled();
  });

  it('gives "running" when the server accepted the request but still runs after the end check', async () => {
    const { terminator, signal, isRunning } = terminatorWith({ ports: portsOf([[OTHER, [4002]]]), running: () => true });
    expect((await terminator.terminate(OTHER, startOf(OTHER))).outcome).toBe('running');
    expect(isRunning).toHaveBeenCalled();
    expect(signal).not.toHaveBeenCalled();
  });

  it('a refused request falls back to SIGTERM', async () => {
    const { terminator, signal, requestShutdown } = terminatorWith({ ports: portsOf([[OTHER, [4002]]]), shutdownAccepted: false });
    expect((await terminator.terminate(OTHER, startOf(OTHER))).outcome).toBe('ended');
    expect(requestShutdown).toHaveBeenCalledWith(4002);
    expect(signal).toHaveBeenCalledTimes(1);
    expect(signal).toHaveBeenCalledWith(OTHER, 'SIGTERM');
  });

  it('a server with no listening port gets SIGTERM and no request', async () => {
    const { terminator, signal, requestShutdown } = terminatorWith({ ports: portsOf([]) });
    expect((await terminator.terminate(OTHER, startOf(OTHER))).outcome).toBe('ended');
    expect(requestShutdown).not.toHaveBeenCalled();
    expect(signal).toHaveBeenCalledWith(OTHER, 'SIGTERM');
  });

  it('a reader without readListeningPorts gives no port: SIGTERM and no request', async () => {
    const { terminator, signal, requestShutdown } = terminatorWith({ ports: 'no reader method' });
    expect((await terminator.terminate(OTHER, startOf(OTHER))).outcome).toBe('ended');
    expect(requestShutdown).not.toHaveBeenCalled();
    expect(signal).toHaveBeenCalledWith(OTHER, 'SIGTERM');
  });

  it('a fake Claude gets SIGTERM and no request, even when it listens on a port', async () => {
    const { terminator, signal, requestShutdown } = terminatorWith({ ports: portsOf([[FAKE_CLI, [7000]]]) });
    expect((await terminator.terminate(FAKE_CLI, startOf(FAKE_CLI))).outcome).toBe('ended');
    expect(requestShutdown).not.toHaveBeenCalled();
    expect(signal).toHaveBeenCalledWith(FAKE_CLI, 'SIGTERM');
  });

  it('a PID with another start time is "gone": no request and no signal', async () => {
    const { terminator, signal, requestShutdown } = terminatorWith({ ports: portsOf([[OTHER, [4002]]]) });
    expect((await terminator.terminate(OTHER, startOf(OTHER) + 1)).outcome).toBe('gone');
    expect(requestShutdown).not.toHaveBeenCalled();
    expect(signal).not.toHaveBeenCalled();
  });
});

describe('plan-windows_native/REQ-15 Terminate of the current instance on Windows', () => {
  it('answers "ended" and sends nothing before the answer; afterAnswer then requests the shutdown on its own port', async () => {
    const { terminator, signal, requestShutdown } = terminatorWith({ ports: portsOf([[OWN, [4001]]]) });
    const result = await terminator.terminate(OWN, startOf(OWN));
    expect(result.outcome).toBe('ended');
    expect(requestShutdown).not.toHaveBeenCalled();
    expect(signal).not.toHaveBeenCalled();
    expect(result.afterAnswer).toBeTypeOf('function');
    await result.afterAnswer?.();
    await vi.waitFor(() => expect(requestShutdown).toHaveBeenCalledWith(4001));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(signal).not.toHaveBeenCalled();
  });

  it('afterAnswer falls back to SIGTERM to itself when the request is refused', async () => {
    const { terminator, signal } = terminatorWith({ ports: portsOf([[OWN, [4001]]]), shutdownAccepted: false });
    const result = await terminator.terminate(OWN, startOf(OWN));
    await result.afterAnswer?.();
    await vi.waitFor(() => expect(signal).toHaveBeenCalledWith(OWN, 'SIGTERM'));
    expect(signal).toHaveBeenCalledTimes(1);
  });

  it('with no port, afterAnswer sends SIGTERM to itself and no request', async () => {
    const { terminator, signal, requestShutdown } = terminatorWith({ ports: portsOf([]) });
    const result = await terminator.terminate(OWN, startOf(OWN));
    expect(result.outcome).toBe('ended');
    expect(signal).not.toHaveBeenCalled();
    await result.afterAnswer?.();
    expect(signal).toHaveBeenCalledWith(OWN, 'SIGTERM');
    expect(requestShutdown).not.toHaveBeenCalled();
  });
});

describe('the Linux rules stay the same (plan-windows_native/REQ-15)', () => {
  it('on Linux a server with a port gets SIGTERM and no request', async () => {
    const { terminator, signal, requestShutdown } = terminatorWith({ platform: 'linux', ports: portsOf([[OTHER, [4002]]]) });
    expect((await terminator.terminate(OTHER, startOf(OTHER))).outcome).toBe('ended');
    expect(requestShutdown).not.toHaveBeenCalled();
    expect(signal).toHaveBeenCalledWith(OTHER, 'SIGTERM');
  });

  it('on Linux the current instance signals itself after the answer, with no request', async () => {
    const { terminator, signal, requestShutdown } = terminatorWith({ platform: 'linux', ports: portsOf([[OWN, [4001]]]) });
    const result = await terminator.terminate(OWN, startOf(OWN));
    await result.afterAnswer?.();
    expect(signal).toHaveBeenCalledWith(OWN, 'SIGTERM');
    expect(requestShutdown).not.toHaveBeenCalled();
  });
});

describe('the default shutdown request (plan-windows_native/REQ-15)', () => {
  const servers: http.Server[] = [];
  afterEach(async () => {
    await Promise.all(servers.splice(0).map((s) => new Promise((resolve) => s.close(resolve))));
  });

  /** A local HTTP server that answers every request with `status` and records method and path. */
  async function listener(status: number) {
    const seen: string[] = [];
    const httpServer = http.createServer((request, response) => {
      seen.push(`${request.method} ${request.url}`);
      response.writeHead(status, { 'content-type': 'application/json' }).end('{}');
    });
    servers.push(httpServer);
    await new Promise<void>((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
    return { port: (httpServer.address() as net.AddressInfo).port, seen };
  }

  it('POSTs /api/server/shutdown on 127.0.0.1:<port>; a 2xx answer means no signal', async () => {
    const { port, seen } = await listener(202);
    const { terminator, signal } = terminatorWith({ ports: portsOf([[OTHER, [port]]]), requestShutdown: 'default' });
    expect((await terminator.terminate(OTHER, startOf(OTHER))).outcome).toBe('ended');
    expect(seen).toEqual(['POST /api/server/shutdown']);
    expect(signal).not.toHaveBeenCalled();
  });

  it('a non-2xx answer counts as refused: SIGTERM', async () => {
    const { port, seen } = await listener(403);
    const { terminator, signal } = terminatorWith({ ports: portsOf([[OTHER, [port]]]), requestShutdown: 'default' });
    await terminator.terminate(OTHER, startOf(OTHER));
    expect(seen).toEqual(['POST /api/server/shutdown']);
    expect(signal).toHaveBeenCalledWith(OTHER, 'SIGTERM');
  });

  it('a port where nothing listens counts as refused: SIGTERM', async () => {
    const { port } = await listener(202);
    await new Promise((resolve) => servers.pop()!.close(resolve));
    const { terminator, signal } = terminatorWith({ ports: portsOf([[OTHER, [port]]]), requestShutdown: 'default' });
    await terminator.terminate(OTHER, startOf(OTHER));
    expect(signal).toHaveBeenCalledWith(OTHER, 'SIGTERM');
  });
});
