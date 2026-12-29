import { randomBytes } from 'node:crypto';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import http from 'node:http';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import sqlite3 from 'sqlite3';

const apiKey = randomBytes(32).toString('hex');
const staffPin = randomBytes(12).toString('hex');
const port = 41000 + Math.floor(Math.random() * 12000);
const baseUrl = `http://127.0.0.1:${port}`;
const madridToday = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(new Date());
const bookingDate = new Date(Date.parse(madridToday + 'T12:00:00.000Z') + 86400000).toISOString().slice(0, 10);
const days = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
const workingHours = JSON.stringify(days.map(day => ({ day, open: '09:00', close: '10:30', enabled: true })));

let tempDir;
let dbPath;
let db;
let server;
let mockWebhook;
let demoMigration;
const managerNotices=[];
let rejectNextNotice=false;
const serverOutput = [];

const dbRun = (database, sql, params = []) => new Promise((resolve, reject) => {
  database.run(sql, params, function (error) {
    if (error) reject(error);
    else resolve(this);
  });
});
const dbGet = (database, sql, params = []) => new Promise((resolve, reject) => {
  database.get(sql, params, (error, row) => error ? reject(error) : resolve(row));
});
const dbClose = database => new Promise((resolve, reject) => database.close(error => error ? reject(error) : resolve()));

const api = (pathname, options = {}) => fetch(baseUrl + pathname, {
  ...options,
  headers: { 'X-API-Key': apiKey, ...(options.headers || {}) }
});

before(async () => {
  tempDir = await mkdtemp(path.join(os.tmpdir(), 'bettynails-n8n-'));
  dbPath = path.join(tempDir, 'bettynails-test.db');
  mockWebhook = http.createServer((req,res)=>{
    let body=''; req.on('data',chunk=>{body+=chunk;}); req.on('end',()=>{
      if(req.headers['x-bj-booking-key'] !== 'synthetic-only') {res.writeHead(401);res.end('{}');return;}
      managerNotices.push(JSON.parse(body));
      if(rejectNextNotice){rejectNextNotice=false;res.writeHead(503,{'Content-Type':'application/json'});res.end('{}');return;}
      res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify({key:{id:'local-'+managerNotices.length}}));
    });
  });
  await new Promise(resolve=>mockWebhook.listen(0,'127.0.0.1',resolve));
  await writeFile(path.join(tempDir,'booking-notifications.json'), JSON.stringify({url:'http://127.0.0.1:'+mockWebhook.address().port,key:'synthetic-only'}),{mode:0o600});

  // Simula la tabla histórica con el nombre mojibake que existe en producción.
  const legacyName = 'sal' + String.fromCharCode(0x00c3, 0x00b3) + 'n_config';
  const setupDb = new sqlite3.Database(dbPath);
  await dbRun(setupDb, `CREATE TABLE "${legacyName}" (
    id TEXT PRIMARY KEY, name TEXT, description TEXT, phone TEXT, email TEXT, address TEXT, hours TEXT,
    logo TEXT, coverPhoto TEXT, primaryColor TEXT, accentColor TEXT, backgroundColor TEXT, whatsapp TEXT,
    calendarPublic INTEGER, workingHours TEXT, blockedSlots TEXT, vacations TEXT, nailShapes TEXT,
    nailLengths TEXT, nailStyles TEXT, products TEXT, updatedAt TEXT
  )`);
  await dbRun(setupDb,
    `INSERT INTO "${legacyName}" (id, calendarPublic, workingHours, blockedSlots, vacations)
     VALUES (?, ?, ?, ?, ?)`,
    ['main', 1, JSON.stringify(days.map(day=>({day,open:'09:00',close:'10:30',enabled:day!=='domingo'}))), JSON.stringify([`${bookingDate} 09:30-10:00`]), '[]']
  );
  const previousName = ['BJ', 'Beauty'].join(' ');
  await dbRun(setupDb, `UPDATE "${legacyName}" SET name=?, phone=?, whatsapp=?, logo=? WHERE id='main'`,
    [previousName, '600 000 042', '34600000043', 'crown']);
  await dbRun(setupDb, 'CREATE TABLE site_content (key TEXT PRIMARY KEY, value TEXT, updatedAt TEXT)');
  await dbRun(setupDb, 'INSERT INTO site_content (key,value) VALUES (?,?)', ['hero_kicker', 'Estudio ' + previousName.toUpperCase()]);
  await dbRun(setupDb, 'CREATE TABLE services (id TEXT PRIMARY KEY,name TEXT,duration INTEGER,price REAL,description TEXT,active INTEGER,approvalRequired INTEGER)');
  for (const [id,name,duration,price] of [['diseno-laminado-cejas','Diseño y laminado de cejas',1,10],['manicura','Manicura',2,20],['pedicura','Pedicura',3,30]]) {
    await dbRun(setupDb,'INSERT INTO services (id,name,duration,price,description,active,approvalRequired) VALUES (?,?,?,?,?,1,NULL)',[id,name,duration,price,'Prueba sintética']);
  }
  await dbClose(setupDb);

  server = spawn(process.execPath, [path.join(process.cwd(), 'server.js')], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      PORT: String(port),
      HOST: '127.0.0.1',
      DB_PATH: dbPath,
      N8N_API_KEY: apiKey,
      STAFF_PIN: staffPin,
      SLOT_MINUTES: '0',
      N8N_MIN_LEAD_MINUTES: '0',
      SMTP_USER: '',
      SMTP_PASS: '',
      BJ_BOOKING_WEBHOOK_URL: '',
      BJ_BOOKING_WEBHOOK_KEY_FILE: ''
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  server.stdout.on('data', chunk => serverOutput.push(String(chunk)));
  server.stderr.on('data', chunk => serverOutput.push(String(chunk)));

  let ready = false;
  for (let attempt = 0; attempt < 150; attempt++) {
    try {
      const response = await fetch(baseUrl + '/api/health');
      if (response.ok) { ready = true; break; }
    } catch { /* server is still starting */ }
    await delay(100);
  }
  if (!ready) throw new Error('Bettynails test server did not become ready. Output: ' + serverOutput.join('').slice(-5000));

  db = new sqlite3.Database(dbPath);
  const salonName = 'sal' + String.fromCharCode(0x00f3) + 'n_config';
  demoMigration = {
    prices: await new Promise((resolve,reject)=>db.all('SELECT id,duration,price,approvalRequired FROM services ORDER BY id',(error,rows)=>error?reject(error):resolve(rows))),
    hours:JSON.parse((await dbGet(db,`SELECT workingHours FROM "${salonName}" WHERE id='main'`)).workingHours)
  };
  await dbRun(db,"UPDATE services SET category=CASE id WHEN 'manicura' THEN 'manicura' WHEN 'pedicura' THEN 'pedicura' ELSE 'cejas' END");
  await dbRun(db, "UPDATE services SET duration = 30, price = 20 WHERE id = 'manicura'");
  await dbRun(db, "UPDATE services SET duration = 30, price = 25 WHERE id = 'pedicura'");
  await dbRun(db, `UPDATE "${salonName}" SET calendarPublic = 1, workingHours = ?, blockedSlots = ?, vacations = ? WHERE id = 'main'`,
    [workingHours, JSON.stringify([`${bookingDate} 09:30-10:00`]), '[]']);
  await dbRun(db,
    `INSERT INTO appointments
      (id, locator, serviceIds, addonIds, specialistId, date, time, totalPrice, totalDuration,
       clientName, clientPhone, clientEmail, status, notes, createdAt, updatedAt)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ['existing-test', 'BTN-0001', '["manicura"]', '[]', 'any', bookingDate, '12:00',
      20, 30, 'Cliente de prueba', '600000041', '', 'Confirmada', '',
      new Date().toISOString(), new Date().toISOString()]
  );
});

after(async () => {
  if (server && server.exitCode === null) {
    server.kill('SIGTERM');
    await Promise.race([new Promise(resolve => server.once('exit', resolve)), delay(3000)]);
    if (server.exitCode === null) server.kill('SIGKILL');
  }
  if (mockWebhook) await new Promise(resolve=>mockWebhook.close(resolve));
  if (db) await dbClose(db);
  if (tempDir) await rm(tempDir, { recursive: true, force: true });
});

test('migra el nombre antiguo de salón sin perder su configuración', async () => {
  const correctName = 'sal' + String.fromCharCode(0x00f3) + 'n_config';
  const tables = await new Promise((resolve, reject) => {
    db.all("SELECT name FROM sqlite_master WHERE type = 'table'", (error, rows) => error ? reject(error) : resolve(rows));
  });
  assert.ok(tables.some(row => row.name === correctName));
  assert.ok(!tables.some(row => row.name.includes(String.fromCharCode(0x00c3, 0x00b3))));
  const config = await dbGet(db, `SELECT calendarPublic, workingHours FROM "${correctName}" WHERE id = 'main'`);
  assert.equal(config.calendarPublic, 1);
  assert.equal(JSON.parse(config.workingHours).length, 7);
});

test('actualiza la marca y mantiene los contactos independientes del salón', async () => {
  const config = await (await fetch(baseUrl + '/api/config')).json();
  assert.equal(config.name, 'Bettynails');
  assert.equal(config.logo, 'monogram');
  assert.equal(config.phone, '600 000 042');
  assert.equal(config.whatsapp, '34600000043');
  const catalog = await (await api('/api/integrations/n8n/catalog')).json();
  assert.equal(catalog.salon.name, config.name);
  const { content } = await (await fetch(baseUrl + '/api/content')).json();
  assert.equal(content.hero_kicker, 'Estudio Bettynails');
});

test('solo Staff puede publicar uno de los cinco estilos sin modificar contenidos', async () => {
  const load = async () => (await (await fetch(baseUrl + '/api/content')).json()).content;
  const initial = await load();
  assert.equal(initial.web_theme, 'classic');
  const headers = { 'Content-Type': 'application/json' };
  const publish = web_theme => fetch(baseUrl + '/api/content', {
    method: 'PUT', headers, body: JSON.stringify({ content: { web_theme } })
  });
  assert.equal((await publish('natural')).status, 401);
  const login = await fetch(baseUrl + '/api/staff/login', { method: 'POST', headers, body: JSON.stringify({ pin: staffPin }) });
  headers.Authorization = 'Bearer ' + (await login.json()).token;
  assert.equal((await publish('inventado')).status, 400);
  assert.deepEqual(await load(), initial);
  for (const id of ['modern', 'natural', 'editorial', 'alternative', 'classic']) {
    assert.equal((await publish(id)).status, 200);
    assert.deepEqual(await load(), { ...initial, web_theme: id });
  }
  assert.equal(await dbGet(db, "SELECT value FROM site_content WHERE key='web_theme'"), undefined);
});

test('solo Staff puede cambiar la foto sin modificar el resto del servicio', async () => {
  const load = () => dbGet(db, 'SELECT * FROM services WHERE active=1 ORDER BY id LIMIT 1');
  const initial = await load();
  const headers = { 'Content-Type': 'application/json' };
  const change = (photo, id = initial.id) => fetch(baseUrl + '/api/services/' + encodeURIComponent(id) + '/photo', {
    method: 'PATCH', headers, body: JSON.stringify({ photo, price: -1 })
  });
  assert.equal((await change('photo:cejas')).status, 401);
  const login = await fetch(baseUrl + '/api/staff/login', { method: 'POST', headers, body: JSON.stringify({ pin: staffPin }) });
  headers.Authorization = 'Bearer ' + (await login.json()).token;
  assert.equal((await change('photo:inventada')).status, 400);
  assert.equal((await change('photo:cejas', 'inexistente')).status, 404);
  assert.deepEqual(await load(), initial);
  try {
    for (const icon of ['photo:pedicura', 'data:image/webp;base64,QUJD', '']) {
      assert.equal((await change(icon)).status, 200);
      const current = await load();
      assert.deepEqual(current, { ...initial, icon, updatedAt: current.updatedAt });
      const visible = await (await fetch(baseUrl + '/api/services')).json();
      assert.equal(visible.find(s => s.id === initial.id).icon, icon);
    }
  } finally {
    await dbRun(db, 'UPDATE services SET icon=?, updatedAt=? WHERE id=?', [initial.icon, initial.updatedAt, initial.id]);
  }
});

test('migra exactamente el catálogo demo y conserva los días deshabilitados y la aprobación', async () => {
  assert.deepEqual(demoMigration.prices.map(({duration,price,approvalRequired})=>({duration,price,approvalRequired})),
    Array(3).fill({duration:60,price:20,approvalRequired:null}));
  assert.equal(demoMigration.hours.find(h=>h.day==='domingo').enabled,false);
  assert.equal(demoMigration.hours.filter(h=>h.enabled).length,6);
  assert.ok(demoMigration.hours.filter(h=>h.enabled).every(h=>h.open==='09:00' && h.breakStart==='13:00' && h.breakEnd==='17:00' && h.close==='20:00'));
});

test('protege la API y devuelve el catálogo con la clave correcta', async () => {
  const missing = await fetch(baseUrl + '/api/integrations/n8n/health');
  assert.equal(missing.status, 401);
  const health = await api('/api/integrations/n8n/health');
  assert.equal(health.status, 200);
  assert.equal((await health.json()).service, 'bettynails');
  const catalog = await api('/api/integrations/n8n/catalog');
  assert.equal(catalog.status, 200);
  const body = await catalog.json();
  assert.ok(body.services.some(service => service.id === 'manicura' && service.durationMinutes === 30 && service.price === 20));
});

test('exige teléfono y verifica la titularidad en consultas individuales', async () => {
  assert.equal((await api('/api/integrations/n8n/appointments/existing-test')).status, 400);
  assert.equal((await api('/api/integrations/n8n/appointments/existing-test?phone=699999999')).status, 404);
  assert.equal((await api('/api/integrations/n8n/appointments/existing-test?phone=600000041')).status, 200);
  assert.equal((await api('/api/integrations/n8n/appointments/by-locator/BTN-0001')).status, 400);
  assert.equal((await api('/api/integrations/n8n/appointments/by-locator/BTN-0001?phone=34600000041')).status, 200);
  const byPhone = await api('/api/integrations/n8n/appointments/by-phone/600000041?status=Confirmada');
  assert.equal(byPhone.status, 200);
  assert.equal((await byPhone.json()).count, 1);
  assert.equal((await api('/api/integrations/n8n/appointments/by-phone/123')).status, 400);
});

test('calcula disponibilidad con la cabina genérica y valida fechas y horas', async () => {
  const invalidDate = await api('/api/integrations/n8n/availability?date=2026-02-31&serviceIds=manicura');
  assert.equal(invalidDate.status, 400);
  const valid = await api(`/api/integrations/n8n/availability?date=${bookingDate}&serviceIds=manicura`);
  assert.equal(valid.status, 200);
  const result = await valid.json();
  assert.deepEqual(result.slots.map(slot => slot.time), ['09:00', '10:00']);
  assert.deepEqual(result.slots[0].specialistIds, ['any']);
});

test('crea reservas de forma idempotente y no permite solapamientos', async () => {
  const payload = {
    clientName: 'Cliente de prueba',
    clientPhone: '600000041',
    serviceIds: ['manicura'],
    date: bookingDate,
    time: '09:00',
    notes: 'Prueba automatizada'
  };
  const invalidTime = await api('/api/integrations/n8n/appointments', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...payload, time: '25:00' })
  });
  assert.equal(invalidTime.status, 400);

  const created = await api('/api/integrations/n8n/appointments', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
  });
  assert.equal(created.status, 201);
  const createdBody = await created.json();
  assert.equal(createdBody.appointment.specialistId, 'any');
  assert.equal(createdBody.appointment.totalDuration, 30);
  assert.equal(createdBody.appointment.totalPrice, 20);

  const repeated = await api('/api/integrations/n8n/appointments', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
  });
  assert.equal(repeated.status, 200);
  assert.equal((await repeated.json()).alreadyExists, true);

  const differentServiceSameTime = await api('/api/integrations/n8n/appointments', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...payload, serviceIds: ['pedicura'] })
  });
  assert.equal(differentServiceSameTime.status, 409);
});

test('exige teléfono al cancelar y no permite reactivar una cita cancelada', async () => {
  const missingPhone = await api('/api/integrations/n8n/appointments/existing-test/cancel', { method: 'POST' });
  assert.equal(missingPhone.status, 400);
  const wrongPhone = await api('/api/integrations/n8n/appointments/existing-test/cancel?phone=699999999', { method: 'POST' });
  assert.equal(wrongPhone.status, 404);
  const cancelled = await api('/api/integrations/n8n/appointments/existing-test/cancel?phone=600000041', { method: 'POST' });
  assert.equal(cancelled.status, 200);
  const reactivated = await api('/api/integrations/n8n/appointments/existing-test/confirm?phone=600000041', { method: 'POST' });
  assert.equal(reactivated.status, 403);
});
test('la web comparte horarios y bloqueos con la agenda sin publicar datos internos', async () => {
  const response = await fetch(baseUrl + '/api/public/availability?date=' + bookingDate + '&serviceId=manicura');
  assert.equal(response.status, 200);
  const expected = await (await api('/api/integrations/n8n/availability?date=' + bookingDate + '&serviceIds=manicura')).json();
  assert.deepEqual(await response.json(), {success: true, times: expected.slots.map(slot => slot.time),requiresApproval:false});
  assert.equal((await fetch(baseUrl + '/api/public/availability?date=2026-02-31&serviceId=manicura')).status, 400);
});

test('web confirma servicios normales; los especiales bloquean hueco y requieren Staff', async () => {
  const post = (url, body, token = '') => fetch(baseUrl + '/api/' + url, {
    method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(body)
  });
  const put = (url, body, token) => fetch(baseUrl + '/api/' + url, {
    method:'PUT',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(body)
  });
  const service = await dbGet(db,"SELECT * FROM services WHERE id='manicura'");
  const payload = {serviceType:service.name,serviceId:service.id,preferredDate:bookingDate,
    preferredTime:'10:00',clientName:'Prueba local',clientPhone:'600000000',
    clientEmail:'local@example.invalid',privacyAccepted:true};
  assert.equal((await post('booking-request',{...payload,preferredTime:'09:30'})).status,409);
  const {token}=await (await post('staff/login',{pin:staffPin})).json();
  assert.equal((await put('services/'+service.id,{...service,approvalRequired:true},token)).status,200);
  assert.equal((await dbGet(db,"SELECT approvalRequired FROM services WHERE id='manicura'")).approvalRequired,1);
  const availability = await (await fetch(baseUrl+'/api/public/availability?serviceId=manicura&date='+bookingDate)).json();
  assert.equal(availability.requiresApproval,true);
  const requests = await Promise.all([post('booking-request',payload),post('booking-request',{...payload,clientPhone:'600000001'})]);
  assert.deepEqual(requests.map(r=>r.status).sort(),[201,409]);
  const result=await requests.find(r=>r.status===201).json();
  assert.equal(result.status,'Pendiente'); assert.ok(result.locator);
  const pending=await dbGet(db,'SELECT status,privacyAcceptedAt,privacyPolicyVersion,noticePending FROM appointments WHERE id=?',[result.id]);
  assert.equal(pending.status,'Pendiente'); assert.ok(pending.privacyAcceptedAt); assert.equal(pending.noticePending,'Aceptado por WhatsApp');
  assert.equal(managerNotices.at(-1).text, `Solicitud pendiente de aprobación · Bettynails\nLocalizador: ${result.locator}\nFecha y hora: ${bookingDate} · 10:00\nCliente: Prueba local\nConsulta los detalles en Staff.`);
  const noticeCount=managerNotices.length;
  assert.equal((await api('/api/integrations/n8n/appointments/'+result.id+'/confirm?phone=600000000',{method:'POST'})).status,403);
  assert.equal((await put('appointments/'+result.id,{status:'Completada'},token)).status,409);
  const confirms=await Promise.all([put('appointments/'+result.id,{status:'Confirmada'},token),put('appointments/'+result.id,{status:'Confirmada'},token)]);
  assert.deepEqual(confirms.map(r=>r.status),[200,200]);
  assert.equal(managerNotices.length,noticeCount+1);
  assert.equal((await dbGet(db,'SELECT noticeConfirmed FROM appointments WHERE id=?',[result.id])).noticeConfirmed,'Aceptado por WhatsApp');
  assert.equal(managerNotices.at(-1).text, `Cita confirmada · Bettynails\nLocalizador: ${result.locator}\nFecha y hora: ${bookingDate} · 10:00\nCliente: Prueba local\nConsulta los detalles en Staff.`);
  assert.equal((await put('services/'+service.id,{...service,approvalRequired:false},token)).status,200);
  const checkDate=new Date(Date.parse(bookingDate+'T12:00Z')+2*86400000).toISOString().slice(0,10);
  const confirmed=await post('booking-request',{...payload,preferredDate:checkDate});
  assert.equal(confirmed.status,201); assert.equal((await confirmed.json()).status,'Confirmada');
  const legacy=await post('booking-request',{...payload,serviceId:undefined,preferredDate:'',preferredTime:''});
  assert.equal(legacy.status,201); assert.equal((await dbGet(db,'SELECT status FROM booking_requests WHERE id=?',[(await legacy.json()).id])).status,'Pendiente');
});

test('Staff cambia la jornada partida y no se ofrecen citas que crucen la pausa', async () => {
  const login = await fetch(baseUrl+'/api/staff/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({pin:staffPin})});
  const headers = {Authorization:'Bearer '+(await login.json()).token,'Content-Type':'application/json'};
  const config = await (await fetch(baseUrl+'/api/staff/config',{headers})).json();
  const date = new Date(Date.parse(bookingDate+'T12:00:00Z')+86400000).toISOString().slice(0,10);
  const update = breakEnd => fetch(baseUrl+'/api/config',{method:'PUT',headers,body:JSON.stringify({
    ...config, blockedSlots:[], vacations:[],workingHours:days.map(day=>({day,open:'09:00',breakStart:'13:00',breakEnd,close:'20:00',enabled:true}))
  })});
  assert.equal((await update('12:00')).status,400);
  assert.equal((await update('17:00')).status,200);
  await dbRun(db,"UPDATE services SET duration=60,price=20 WHERE id='manicura'");
  const {times} = await (await fetch(baseUrl+'/api/public/availability?serviceId=manicura&date='+date)).json();
  assert.deepEqual(times,['09:00','09:30','10:00','10:30','11:00','11:30','12:00','17:00','17:30','18:00','18:30','19:00']);
});


test('Staff conserva notas al cambiar estado y no reactiva citas canceladas', async () => {
  await dbRun(db, "UPDATE appointments SET notes='Nota privada de prueba', status='Confirmada' WHERE id='existing-test'");
  const login = await fetch(baseUrl+'/api/staff/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({pin:staffPin})});
  const headers = {Authorization:'Bearer '+(await login.json()).token,'Content-Type':'application/json'};
  const update = (id, body) => fetch(baseUrl+'/api/appointments/'+id,{method:'PUT',headers,body:JSON.stringify(body)});
  const id='existing-test';
  assert.equal((await update(id,{status:'Completada'})).status,200);
  assert.deepEqual(await dbGet(db,'SELECT status,notes FROM appointments WHERE id=?',[id]),{status:'Completada',notes:'Nota privada de prueba'});
  assert.equal((await update(id,{status:'Confirmada'})).status,200);
  assert.equal((await update(id,{notes:'Nota modificada'})).status,200);
  assert.deepEqual(await dbGet(db,'SELECT status,notes FROM appointments WHERE id=?',[id]),{status:'Confirmada',notes:'Nota modificada'});
  assert.equal((await update(id,{status:'inventado'})).status,400);
  assert.equal((await update(id,{status:'Cancelada'})).status,200);
  assert.equal((await update(id,{status:'Cancelada'})).status,200);
  assert.equal((await update(id,{status:'Confirmada'})).status,409);
  assert.equal((await update(id,{status:'Completada'})).status,409);
  assert.deepEqual(await dbGet(db,'SELECT status,notes FROM appointments WHERE id=?',[id]),{status:'Cancelada',notes:'Nota modificada'});
  assert.equal((await update('missing-synthetic',{status:'Confirmada'})).status,404);
});


test('una avería de avisos no deshace la reserva ni su aprobación por Staff', async () => {
  const login=await fetch(baseUrl+'/api/staff/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({pin:staffPin})});
  const headers={Authorization:'Bearer '+(await login.json()).token,'Content-Type':'application/json'};
  const service=await dbGet(db,"SELECT * FROM services WHERE id='pedicura'");
  const updated=await fetch(baseUrl+'/api/services/'+service.id,{method:'PUT',headers,body:JSON.stringify({...service,approvalRequired:true})});
  assert.equal(updated.status,200);
  const date=new Date(Date.parse(bookingDate+'T12:00Z')+4*86400000).toISOString().slice(0,10);
  rejectNextNotice=true;
  const created=await api('/api/integrations/n8n/appointments',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({clientName:'Ensayo aviso fallido',clientPhone:'600000004',clientEmail:'local@example.invalid',serviceIds:[service.id],date,time:'09:00'})});
  assert.equal(created.status,201);
  const body=await created.json();
  assert.equal(body.appointment.status,'Pendiente');
  assert.equal(body.managerNotification,'Envio sin confirmar');
  rejectNextNotice=true;
  const confirm=()=>fetch(baseUrl+'/api/appointments/'+body.appointment.id,{method:'PUT',headers,body:JSON.stringify({status:'Confirmada'})});
  const res=await confirm();
  assert.equal(res.status,200);
  assert.deepEqual(await res.json(),{success:true,notification:'no enviado',managerNotification:'Envio sin confirmar'});
  assert.deepEqual(await dbGet(db,'SELECT status,noticePending,noticeConfirmed FROM appointments WHERE id=?',[body.appointment.id]),{status:'Confirmada',noticePending:'Envio sin confirmar',noticeConfirmed:'Envio sin confirmar'});
  const noticeCount=managerNotices.length;
  assert.equal((await confirm()).status,200);
  assert.equal(managerNotices.length,noticeCount);
});


test('si existe otro servicio activo, no se reescribe el catálogo demo parcialmente personalizado', async () => {
  const dir=await mkdtemp(path.join(os.tmpdir(),'bettynails-demo-custom-'));
  const file=path.join(dir,'custom.sqlite');
  const secondPort=port+1;
  let fixture,child;
  try {
    fixture=new sqlite3.Database(file);
    await dbRun(fixture,'CREATE TABLE services (id TEXT PRIMARY KEY,name TEXT,duration INTEGER,price REAL,description TEXT,active INTEGER)');
    for(const [id,duration,price] of [['diseno-laminado-cejas',1,10],['manicura',2,20],['pedicura',3,30],['custom-demo',45,35]]) {
      await dbRun(fixture,'INSERT INTO services (id,name,duration,price,description,active) VALUES (?,?,?,?,?,1)',[id,id,duration,price,'Prueba sintética']);
    }
    await dbClose(fixture);fixture=null;
    child=spawn(process.execPath,[path.join(process.cwd(),'server.js')],{cwd:process.cwd(),env:{...process.env,PORT:String(secondPort),HOST:'127.0.0.1',DB_PATH:file,STAFF_PIN:'',N8N_API_KEY:'',SMTP_USER:'',SMTP_PASS:'',SALON_NOTIFICATION_EMAIL:'',BJ_BOOKING_WEBHOOK_URL:'',BJ_BOOKING_WEBHOOK_KEY_FILE:''},stdio:'ignore'});
    let ready=false;
    for(let i=0;i<100;i++){try{const r=await fetch('http://127.0.0.1:'+secondPort+'/api/health');if(r.ok){ready=true;break}}catch{} await delay(100)}
    assert.ok(ready);
    fixture=new sqlite3.Database(file,sqlite3.OPEN_READONLY);
    const rows=await new Promise((resolve,reject)=>fixture.all('SELECT id,duration,price FROM services ORDER BY id',(error,v)=>error?reject(error):resolve(v)));
    assert.deepEqual(rows,[{id:'custom-demo',duration:45,price:35},{id:'diseno-laminado-cejas',duration:1,price:10},{id:'manicura',duration:2,price:20},{id:'pedicura',duration:3,price:30}]);
  } finally {
    if(fixture)await dbClose(fixture);
    if(child&&child.exitCode===null){child.kill('SIGTERM');await Promise.race([new Promise(resolve=>child.once('exit',resolve)),delay(3000)]);if(child.exitCode===null)child.kill('SIGKILL')}
    await rm(dir,{recursive:true,force:true});
  }
});
