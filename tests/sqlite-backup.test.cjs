'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const sqlite3 = require('sqlite3');
const exec = promisify(execFile);
const tool = path.resolve(__dirname, '../scripts/sqlite-backup.cjs');
const run = (db, sql) => new Promise((resolve, reject) => db.run(sql, error => error ? reject(error) : resolve()));
const close = db => new Promise((resolve, reject) => db.close(error => error ? reject(error) : resolve()));

test('backup SQLite online: copia privada íntegra, sin filas en salida ni sobrescritura', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bettynails-sqlite-backup-'));
  const source = path.join(dir,'source.sqlite');
  const dest = path.join(dir,'snapshot.sqlite');
  const synthetic = 'SYNTHETIC-PRIVATE-ROW-NEVER-PRINT';
  let db;
  try {
    await fs.chmod(dir, 0o700);
    db = new sqlite3.Database(source);
    await run(db, 'PRAGMA journal_mode=WAL');
    await run(db, 'CREATE TABLE synthetic (name TEXT)');
    await run(db, "INSERT INTO synthetic VALUES ('" + synthetic + "')");
    const inspection = await exec(process.execPath,[tool,'inspect',source]);
    assert.ok(!inspection.stdout.includes(synthetic));
    assert.deepEqual(JSON.parse(inspection.stdout).counts,{synthetic:1});
    const result = await exec(process.execPath,[tool,'backup',source,dest]);
    assert.ok(!result.stdout.includes(synthetic));
    const details = JSON.parse(result.stdout);
    assert.equal(details.quick_check,'ok');
    assert.equal(details.stable,true);
    assert.deepEqual(details.counts,{synthetic:1});
    assert.match(details.sha256,/^[0-9a-f]{64}$/);
    assert.equal((await fs.stat(dest)).mode & 0o777,0o600);
    const before = await fs.readFile(dest);
    await assert.rejects(exec(process.execPath,[tool,'backup',source,dest]),/EEXIST/);
    assert.deepEqual(await fs.readFile(dest),before);
  } finally {
    if(db) await close(db);
    await fs.rm(dir,{recursive:true,force:true});
  }
});
