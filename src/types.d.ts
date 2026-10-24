// Hyperswarm and HyperDHT ship without TypeScript types; only what Securee uses is declared.
declare module 'hyperdht' {
  import type { Duplex } from 'node:stream';
  export interface DhtStream extends Duplex { remotePublicKey: Buffer; opened: Promise<boolean> }
  export interface DhtServer { listen(keyPair: { publicKey: Buffer; secretKey: Buffer }): Promise<void>; close(): Promise<void> }
  export default class HyperDHT {
    constructor(opts?: Record<string, unknown>);
    static keyPair(seed?: Buffer): { publicKey: Buffer; secretKey: Buffer };
    connect(publicKey: Buffer, opts?: { keyPair?: { publicKey: Buffer; secretKey: Buffer } }): DhtStream;
    createServer(onConnection: (conn: DhtStream) => void): DhtServer;
    destroy(): Promise<void>;
  }
}

declare module '@hyperswarm/secret-stream' {
  import type { Duplex } from 'node:stream';
  export default class NoiseSecretStream extends Duplex {
    constructor(isInitiator: boolean, rawStream: Duplex, opts?: { keyPair?: { publicKey: Buffer; secretKey: Buffer }; remotePublicKey?: Buffer });
    remotePublicKey: Buffer;
    opened: Promise<boolean>;
  }
}

declare module 'hyperswarm' {
  import type { Duplex } from 'node:stream';
  import type { EventEmitter } from 'node:events';
  export interface PeerConnection extends Duplex { remotePublicKey: Buffer }
  export default class Hyperswarm extends EventEmitter {
    constructor(opts?: { keyPair?: { publicKey: Buffer; secretKey: Buffer }; firewall?: (remotePublicKey: Buffer) => boolean });
    listen(): Promise<void>;
    joinPeer(publicKey: Buffer): void;
    leavePeer(publicKey: Buffer): void;
    destroy(): Promise<void>;
    on(event: 'connection', fn: (conn: PeerConnection) => void): this;
  }
}
