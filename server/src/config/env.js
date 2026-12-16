import dotenv from 'dotenv';
import { BlockList, isIP } from 'node:net';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const serverRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
dotenv.config({ path: resolve(serverRoot, '.env') });

export function parseTrustedProxies(value) {
  if (!value?.trim()) return false;
  const proxies = value.split(',').map((entry) => entry.trim());
  const mappedIPv4 = new BlockList();
  mappedIPv4.addSubnet('::ffff:0:0', 96, 'ipv6');
  for (const entry of proxies) {
    const [address, prefix, extra] = entry.split('/');
    const family = isIP(address);
    if (!family || address.includes('%') || extra !== undefined) {
      throw new Error('TRUSTED_PROXIES must contain only comma-separated IP addresses or CIDRs.');
    }
    if (prefix === undefined) continue;
    if (!/^[1-9]\d*$/.test(prefix) || Number(prefix) > (family === 4 ? 32 : 128)) {
      throw new Error('TRUSTED_PROXIES requires a valid nonzero CIDR prefix.');
    }
    if (family === 6 && mappedIPv4.check(address, 'ipv6')) {
      throw new Error('TRUSTED_PROXIES requires IPv4 notation for mapped IPv4 networks.');
    }
  }
  return proxies;
}

export const config = {
  port: Number(process.env.PORT || 4000),
  mongoUri: process.env.MONGODB_URI,
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '2h',
  origins: (process.env.CORS_ORIGINS || 'http://localhost:5173,http://localhost:5174').split(',').map((s) => s.trim()),
  trustedProxies: parseTrustedProxies(process.env.TRUSTED_PROXIES),
  production: process.env.NODE_ENV === 'production',
};
export function assertConfig() {
  if (!config.mongoUri) throw new Error('Missing MONGODB_URI; copy server/.env.example to server/.env');
  if (!config.jwtSecret || config.jwtSecret.length < 32 || config.jwtSecret.startsWith('REPLACE_')) {
    throw new Error('Set JWT_SECRET to a unique random value with 32+ characters.');
  }
}
