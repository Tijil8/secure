// Reads the passphrase from the person: a * per character on a terminal (paste works), or one line from stdin when piped.
import readline from 'node:readline';

export function readPassphrase(question: string): Promise<string> {
  const stdin = process.stdin;
  if (!stdin.isTTY) {
    return new Promise((resolve, reject) => {
      const rl = readline.createInterface({ input: stdin });
      rl.once('line', (l) => { resolve(l); rl.close(); });
      rl.once('close', () => reject(new Error('No passphrase given.')));
    });
  }
  return new Promise((resolve) => {
    process.stderr.write(question);
    let value = '';
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');
    const onData = (ch: string) => {
      for (const c of ch) {
        if (c === '\r' || c === '\n') { stdin.setRawMode(false); stdin.pause(); stdin.off('data', onData); process.stderr.write('\n'); return resolve(value); }
        if (c === '\u0003') { process.stderr.write('\n'); process.exit(130); }
        if (c === '\u007f' || c === '\b') { if (value) { value = value.slice(0, -1); process.stderr.write('\b \b'); } continue; }
        if (c < ' ') continue;
        value += c; process.stderr.write('*');
      }
    };
    stdin.on('data', onData);
  });
}
