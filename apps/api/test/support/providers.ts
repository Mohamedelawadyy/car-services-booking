import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { importPKCS8, SignJWT } from 'jose';
import { SMTPServer } from 'smtp-server';

const listening = (server: Server) =>
  new Promise<number>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve((server.address() as AddressInfo).port));
  });

interface WhatsAppMessage {
  path: string;
  authorization: string | undefined;
  body: {
    to: string;
    template: { name: string; components: { type: string; parameters: { text: string }[] }[] };
  };
}

/** Stands in for Meta's server and for Google's keys. */
export async function startProviders() {
  const messages: WhatsAppMessage[] = [];
  const state = { whatsAppFails: false };
  const google = makeCertificate();

  const http = createServer((request, response) => {
    let raw = '';
    request.on('data', (chunk) => (raw += chunk));
    request.on('end', () => {
      response.setHeader('content-type', 'application/json');
      if (request.url === '/certs') {
        response.setHeader('cache-control', 'public, max-age=3600');
        response.end(JSON.stringify({ [google.kid]: google.certificate }));
      } else if (state.whatsAppFails) {
        response.statusCode = 400;
        response.end(JSON.stringify({ error: { message: 'Template does not exist' } }));
      } else {
        messages.push({
          path: request.url ?? '',
          authorization: request.headers.authorization,
          body: JSON.parse(raw),
        });
        response.end(JSON.stringify({ messages: [{ id: 'wamid.test' }] }));
      }
    });
  });
  const httpPort = await listening(http);

  const emails: { to: string; text: string }[] = [];
  const smtp = new SMTPServer({
    disabledCommands: ['STARTTLS', 'AUTH'],
    onData(stream, session, done) {
      let raw = '';
      stream.on('data', (chunk) => (raw += chunk));
      stream.on('end', () => {
        const to = session.envelope.rcptTo[0]?.address ?? '';
        const encoded = raw.slice(raw.indexOf('\r\n\r\n') + 4);
        const text = /transfer-encoding: base64/i.test(raw)
          ? Buffer.from(encoded, 'base64').toString('utf8')
          : encoded;
        emails.push({ to, text });
        done();
      });
    },
  });
  const smtpPort = await new Promise<number>((resolve) => {
    const server = smtp.listen(0, '127.0.0.1', () =>
      resolve((server.address() as AddressInfo).port),
    );
  });

  return {
    state,
    messages,
    emails,
    url: `http://127.0.0.1:${httpPort}`,
    smtpPort,
    lastWhatsAppCode: (phone: string) => {
      const message = messages.findLast((m) => `+${m.body.to}` === phone);
      return message?.body.template.components[0]?.parameters[0]?.text ?? '';
    },
    lastEmailCode: (email: string) =>
      /\b(\d{6})\b/.exec(emails.findLast((m) => m.to === email)?.text ?? '')?.[1] ?? '',
    /** An ID token like the ones Firebase gives the app after an SMS. */
    firebaseToken: async (claims: Record<string, unknown>, projectId: string) => {
      const now = Math.floor(Date.now() / 1000);
      return new SignJWT({
        auth_time: now,
        firebase: { sign_in_provider: 'phone' },
        ...claims,
      })
        .setProtectedHeader({ alg: 'RS256', kid: google.kid })
        .setSubject('firebase-user')
        .setIssuedAt(now)
        .setExpirationTime(now + 3600)
        .setAudience(projectId)
        .setIssuer(`https://securetoken.google.com/${projectId}`)
        .sign(await importPKCS8(google.privateKey, 'RS256'));
    },
    stop: async () => {
      http.close();
      await new Promise<void>((resolve) => smtp.close(resolve));
    },
  };
}

export type Providers = Awaited<ReturnType<typeof startProviders>>;

/** Google publishes certificates, which Node cannot make by itself. */
function makeCertificate() {
  const dir = mkdtempSync(join(tmpdir(), 'firebase-cert-'));
  try {
    const key = join(dir, 'key.pem');
    const cert = join(dir, 'cert.pem');
    execFileSync(
      'openssl',
      ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', '/CN=test'].concat(
        ['-keyout', key, '-out', cert],
      ),
      { stdio: 'ignore' },
    );
    return {
      kid: 'test-key',
      privateKey: readFileSync(key, 'utf8'),
      certificate: readFileSync(cert, 'utf8'),
    };
  } finally {
    rmSync(dir, { recursive: true });
  }
}
