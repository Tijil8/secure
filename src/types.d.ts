// Hyperswarm and HyperDHT ship without TypeScript types; only what Agent Link uses is declared.
declare module 'hyperdht' {
  export default class HyperDHT {
    static keyPair(seed?: Buffer): { publicKey: Buffer; secretKey: Buffer };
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
