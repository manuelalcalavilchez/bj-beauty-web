#!/usr/bin/env node
'use strict';

// Copia y auditoría sin emitir filas ni secretos, con sqlite3 del proyecto.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const sqlite3 = require('sqlite3');

const open = file => new Promise((resolve, reject) => {
  const db = new sqlite3.Database(file, sqlite3.OPEN_READONLY, error => error ? reject(error) : resolve(db));
});
const all = (db, sql, params = []) => new Promise((resolve, reject) => {
  db.all(sql, params, (error, rows) => error ? reject(error) : resolve(rows));
});
const run = (db, sql, params = []) => new Promise((resolve, reject) => {
  db.run(sql, params, error => error ? reject(error) : resolve());
});
const close = db => new Promise((resolve, reject) => db.close(error => error ? reject(error) : resolve()));
const ident = name => '"' + name.replace(/"/g, '""') + '"';
const sha256 = value => crypto.createHash('sha256').update(value).digest('hex');
const digestFile = file => new Promise((resolve, reject) => {
  const hash = crypto.createHash('sha256');
  const stream = fs.createReadStream(file);
  stream.on('data', chunk => hash.update(chunk));
  stream.on('error', reject);
  stream.on('end', () => resolve(hash.digest('hex')));
});

async function snapshot(db) {
  await run(db, 'BEGIN');
  try {
    const checked = await all(db, 'PRAGMA quick_check');
    if (checked.length !== 1 || checked[0].quick_check !== 'ok') throw Error('SQLite quick_check failed');
    const schema = await all(db, "SELECT type,name,tbl_name,sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY type,name");
    const counts = {};
    for (const { name } of schema.filter(x => x.type === 'table')) {
      counts[name] = (await all(db, 'SELECT count(*) AS n FROM ' + ident(name)))[0].n;
    }
    const version = (await all(db, 'PRAGMA data_version'))[0].data_version;
    return {quick_check:'ok', schemaSha256:sha256(JSON.stringify(schema)), counts, version};
  } finally { await run(db, 'ROLLBACK'); }
}

async function main() {
  const [action, sourceInput, destinationInput, ...extra] = process.argv.slice(2);
  if (!['inspect','backup'].includes(action) || !sourceInput || extra.length ||
      (action === 'backup' ? !destinationInput : !!destinationInput)) {
    throw Error('Uso: node scripts/sqlite-backup.cjs inspect SOURCE | backup SOURCE DEST');
  }
  const source = fs.realpathSync(sourceInput);
  if (!fs.statSync(source).isFile()) throw Error('La base de origen debe ser un archivo existente');
  const db = await open(source);
  db.configure('busyTimeout', 5000);
  try {
    const before = await snapshot(db);
    if (action === 'inspect') {
      console.log(JSON.stringify({source, ...before}, null, 2));
      return;
    }
    // VACUUM INTO escribe una instantánea coherente incluso si el origen tiene WAL.
    // El destino nunca se sobrescribe y se crea privado antes de ejecutar SQLite.
    const destParent = fs.realpathSync(path.dirname(destinationInput));
    if ((fs.statSync(destParent).mode & 0o077) !== 0) throw Error('Directorio destino debe ser privado (0700)');
    const destination = path.join(destParent, path.basename(destinationInput));
    if (destination === source) throw Error('Origen y destino deben ser distintos');
    fs.closeSync(fs.openSync(destination, 'wx', 0o600));
    await run(db,'VACUUM INTO ?', [destination]);
    const after = await snapshot(db);
    const backup = await open(destination);
    let verified;
    try { verified = await snapshot(backup); } finally { await close(backup); }
    const comparable = ({quick_check,schemaSha256,counts}) => JSON.stringify({quick_check,schemaSha256,counts});
    // data_version detecta commits de otras conexiones durante la copia; no
    // afirmar congelación si el sitio seguía escribiendo.
    const stable = before.version === after.version &&
      comparable(before) === comparable(after) && comparable(after) === comparable(verified);
    const stat = fs.statSync(destination);
    if ((stat.mode & 0o777) !== 0o600) throw Error('Permisos del backup incorrectos');
    console.log(JSON.stringify({source, backup:destination, bytes:stat.size,
      sha256:await digestFile(destination), stable, ...verified}, null, 2));
    if (!stable) process.exitCode = 2;
  } finally { await close(db); }
}

main().catch(error => {
  console.error('SQLite backup/audit failed:', error.code || error.message);
  process.exitCode = 1;
});
