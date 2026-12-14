// Metro watches the whole monorepo (needed for the shared packages). Keep it away from
// build output and large data folders: files changing there (e.g. a web rebuild) crash the watcher.
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
const root = path.resolve(__dirname, '../..');
const esc = (p) => p.replace(/[\\/]/g, '[\\\\/]').replace(/\./g, '\\.');
const ignored = ['apps/web/.next', 'apps/web/test-results', 'apps/web/playwright-report', 'apps/api/dist', 'apps/api/uploads', 'data', 'graphify-out', '.turbo'];

const existing = config.resolver.blockList ? [].concat(config.resolver.blockList) : [];
config.resolver.blockList = [...existing, ...ignored.map((p) => new RegExp(`^${esc(path.join(root, p))}([\\\\/].*)?$`))];

module.exports = config;
