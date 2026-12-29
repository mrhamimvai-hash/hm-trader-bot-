import { RULES, ZONES, PRODUCTS, PACKAGES } from './seed.js';

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS zones(id INTEGER PRIMARY KEY, village TEXT NOT NULL, para TEXT NOT NULL, km REAL NOT NULL, charge INTEGER NOT NULL, urgent INTEGER NOT NULL, active INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS products(id INTEGER PRIMARY KEY, name TEXT NOT NULL, cat TEXT NOT NULL, emoji TEXT NOT NULL, unit TEXT NOT NULL, step REAL NOT NULL, price INTEGER NOT NULL, cost INTEGER NOT NULL, weight REAL NOT NULL, active INTEGER NOT NULL DEFAULT 1, checked INTEGER NOT NULL DEFAULT 0, photo INTEGER NOT NULL DEFAULT 0)`,
  `CREATE TABLE IF NOT EXISTS photos(kind TEXT NOT NULL, id INTEGER NOT NULL, data BLOB NOT NULL, PRIMARY KEY(kind, id))`,
  `CREATE TABLE IF NOT EXISTS riders(id INTEGER PRIMARY KEY, name TEXT NOT NULL, phone TEXT NOT NULL, code_hash TEXT UNIQUE, active INTEGER NOT NULL DEFAULT 1, photo INTEGER NOT NULL DEFAULT 0)`,
  `CREATE TABLE IF NOT EXISTS orders(id INTEGER PRIMARY KEY AUTOINCREMENT, token TEXT NOT NULL UNIQUE, created_at INTEGER NOT NULL, name TEXT NOT NULL, phone TEXT NOT NULL, area TEXT NOT NULL, address TEXT NOT NULL, zone_charge INTEGER NOT NULL, zone_urgent INTEGER NOT NULL, slot_date TEXT NOT NULL, slot TEXT NOT NULL, payer_name TEXT, payer_phone TEXT, pay_method TEXT NOT NULL, trx TEXT, paid INTEGER NOT NULL DEFAULT 0, asked INTEGER NOT NULL, note TEXT, subtotal INTEGER NOT NULL, delivery INTEGER NOT NULL, heavy INTEGER NOT NULL, total INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'new', code TEXT NOT NULL, code_fails INTEGER NOT NULL DEFAULT 0, rider_id INTEGER, done_at INTEGER, done_by TEXT)`,
  `CREATE TABLE IF NOT EXISTS items(id INTEGER PRIMARY KEY AUTOINCREMENT, order_id INTEGER NOT NULL, product_id INTEGER, name TEXT NOT NULL, unit TEXT NOT NULL, qty REAL NOT NULL, price INTEGER, cost INTEGER, weight REAL NOT NULL DEFAULT 0)`,
  `CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY, role TEXT NOT NULL, rider_id INTEGER, expires INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS attempts(key TEXT NOT NULL, at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS reviews(order_id INTEGER PRIMARY KEY, stars INTEGER NOT NULL, text TEXT NOT NULL, at INTEGER NOT NULL, reply TEXT NOT NULL DEFAULT '', hidden INTEGER NOT NULL DEFAULT 0)`,
  `CREATE TABLE IF NOT EXISTS packages(id INTEGER PRIMARY KEY, name TEXT NOT NULL, note TEXT NOT NULL, items TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1)`,
  `CREATE TABLE IF NOT EXISTS free_rides(order_id INTEGER PRIMARY KEY, phone TEXT NOT NULL, ok INTEGER NOT NULL CHECK(ok=1))`,
  `CREATE INDEX IF NOT EXISTS free_rides_phone ON free_rides(phone)`,
  `CREATE TABLE IF NOT EXISTS rider_spots(rider_id INTEGER PRIMARY KEY, lat REAL NOT NULL, lng REAL NOT NULL, acc INTEGER NOT NULL, at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS locations(order_id INTEGER PRIMARY KEY, lat REAL NOT NULL, lng REAL NOT NULL, acc INTEGER NOT NULL, at INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS orders_slot ON orders(slot_date)`,
  `CREATE INDEX IF NOT EXISTS orders_phone ON orders(phone)`,
  `CREATE INDEX IF NOT EXISTS orders_done ON orders(done_at)`,
  `CREATE INDEX IF NOT EXISTS items_order ON items(order_id)`,
  `CREATE INDEX IF NOT EXISTS attempts_key ON attempts(key, at)`,
];

let ready;
export function init(db) {
  return (ready ??= setup(db).catch(e => { ready = null; throw e; }));
}
async function setup(db) {
  await db.batch(SCHEMA.map(s => db.prepare(s)));
  const done = new Set((await db.prepare(`SELECT key FROM settings WHERE key LIKE 'seeded%'`).all()).results.map(x => x.key));
  if (!done.has('seeded_packages')) await db.batch([
    ...PACKAGES.map(([name, note, items], i) => db.prepare(`INSERT OR IGNORE INTO packages VALUES(?,?,?,?,1)`).bind(i + 1, name, note, JSON.stringify(items))),
    db.prepare(`INSERT OR IGNORE INTO settings VALUES('seeded_packages','1')`),
  ]);
  if (done.has('seeded')) return;
  await db.batch([
    ...ZONES.map(z => db.prepare(`INSERT OR IGNORE INTO zones VALUES(?,?,?,?,?,?,?)`).bind(z.id, z.village, z.para, z.km, z.charge, z.urgent, z.active)),
    ...PRODUCTS.map(p => db.prepare(`INSERT OR IGNORE INTO products(id,name,cat,emoji,unit,step,price,cost,weight) VALUES(?,?,?,?,?,?,?,?,?)`).bind(p.id, p.name, p.cat, p.emoji, p.unit, p.step, p.price, p.cost, p.weight)),
    db.prepare(`INSERT OR IGNORE INTO settings VALUES('rules',?)`).bind(JSON.stringify(RULES)),
    db.prepare(`INSERT OR IGNORE INTO settings VALUES('seeded','1')`),
  ]);
}

export async function getSetting(db, key) {
  const r = await db.prepare(`SELECT value FROM settings WHERE key=?`).bind(key).first();
  return r ? JSON.parse(r.value) : null;
}
export const setSetting = (db, key, v) =>
  db.prepare(`INSERT INTO settings VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value`).bind(key, JSON.stringify(v)).run();
export const getRules = async db => ({ ...RULES, ...(await getSetting(db, 'rules')) });
