import { SITE_CONTENT_DEFAULTS, isTheme, validTreatmentPhoto } from './website.js';
import { publicSiteOrigin, renderPublicDocument, renderRobots, renderSitemap } from './render-public-home.js';
import 'dotenv/config';
import express from 'express';
import sqlite3 from 'sqlite3';
import cors from 'cors';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import bodyParser from 'body-parser';
import nodemailer from 'nodemailer';
import crypto from 'crypto';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT || process.env.API_PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';

// Middleware
app.use(cors());
app.use(bodyParser.json({ limit: '50mb' }));
app.use(bodyParser.urlencoded({ limit: '50mb', extended: true }));

// SQLite persistente: el directorio se crea antes de abrir la base de datos.
process.umask(0o077); // Nuevos archivos operativos privados, sin cambiar permisos de archivos existentes.
// Respeta las rutas configuradas y los volúmenes anteriores, sin renombrar bases en uso.
const dataDir = path.join(__dirname, 'data');
const previousFiles = ['bjbeauty.db', 'bjbeauty.sqlite'];
const previousDb = previousFiles.map(file => path.join(dataDir, file)).find(file => fs.existsSync(file));
const dbPath = process.env.DB_PATH || previousDb || path.join(dataDir, 'bettynails.sqlite');
fs.mkdirSync(path.dirname(dbPath), { recursive: true, mode: 0o700 });
const db = new sqlite3.Database(dbPath, (err) => { if (err) console.error('Database error:', err); else console.log('SQLite conectado:', dbPath); });
const dbRun = (sql, params = []) => new Promise((resolve, reject) => { db.run(sql, params, function (err) { if (err) reject(err); else resolve(this); }); });
const dbGet = (sql, params = []) => new Promise((resolve, reject) => { db.get(sql, params, (err, row) => { if (err) reject(err); else resolve(row); }); });
const dbAll = (sql, params = []) => new Promise((resolve, reject) => { db.all(sql, params, (err, rows) => { if (err) reject(err); else resolve(rows || []); }); });
const ensureColumn = async (table, column, definition) => { const columns = await dbAll('PRAGMA table_info(' + table + ')'); if (!columns.some(c => c.name === column)) await dbRun('ALTER TABLE ' + table + ' ADD COLUMN ' + column + ' ' + definition); };

const repairMojibake = (value) => {
  const replacements = [
    ['Ã¡', 'á'], ['Ã©', 'é'], ['Ã­', 'í'], ['Ã³', 'ó'], ['Ãº', 'ú'],
    ['Ã±', 'ñ'], ['Ã‰', 'É'], ['Ã“', 'Ó'], ['Ãš', 'Ú'],
    ['Â·', '·'], ['Â¿', '¿'], ['Â¡', '¡'],
    ['â€™', '’'], ['â€œ', '“'], ['â€', '”']
  ];
  let repaired = String(value);
  for (const [broken, correct] of replacements) repaired = repaired.split(broken).join(correct);
  return repaired;
};

// Solo material público del salón. Nunca se modifican teléfonos de clientes,
// reservas, documentos emitidos ni credenciales de las integraciones.
const retiredPhoneHash = '77790a16d9bb0a891c29aeaa17cf32da46ad1330e4563200d0817d0c87752b39';
const previousBrand = /bj[\s._-]*beauty/i;
const refreshPublicText = value => {
  if (typeof value !== 'string') return value;
  const text = value.replace(/(?<!\d)(?:(?:\+|00)?34[ ().-]*)?6(?:[ ().-]*\d){8}(?!\d)/g, candidate => {
    const local = candidate.replace(/\D/g, '').slice(-9);
    return crypto.createHash('sha256').update(local).digest('hex') === retiredPhoneHash ? '' : candidate;
  });
  return text.replace(/bj[\s._-]*beauty/gi, 'Bettynails');
};

async function updateSalonBrand() {
  const publicFields = {
    salón_config: ['name', 'description', 'phone', 'whatsapp', 'hours', 'address', 'email', 'legalPhone', 'legalTitular',
      'legalAddress', 'legalEmail', 'legalCustomNotice', 'privacyCustomText', 'cookiesCustomText', 'logo'],
    site_content: ['key', 'value'],
    specialists: ['name', 'role', 'description'],
    services: ['name', 'description', 'shortDescription', 'longDescription', 'instagramSource'],
    gallery: ['title', 'caption'],
    offers: ['title', 'description', 'badge'],
  };
  await dbRun('BEGIN IMMEDIATE');
  try {
    for (const [table, fields] of Object.entries(publicFields)) {
      const rows = await dbAll(`SELECT rowid, ${fields.join(', ')} FROM ${table}`);
      for (const row of rows) {
        const changes = {};
        for (const field of fields) {
          const value = row[field];
          if (field === 'key' || typeof value !== 'string') continue;
          let next;
          if (field === 'logo') {
            next = !value || value === '/assets/logo.jpg' || previousBrand.test(row.name)
              || (row.name === 'Bettynails' && ['bloom', 'lotus', 'flower2', 'leaf'].includes(value))
              ? 'monogram' : value;
          } else if (['instagramSource', 'email', 'legalEmail'].includes(field) || /_url$|_handle$/.test(row.key)) {
            // No inventar cuentas, enlaces ni buzones de destino para la nueva marca.
            next = refreshPublicText(value) === value ? value : '';
          } else {
            next = refreshPublicText(value);
          }
          if (next !== value) changes[field] = next;
        }
        const keys = Object.keys(changes);
        if (!keys.length) continue;
        const assignments = keys.map(key => key + ' = ?').join(', ');
        await dbRun(`UPDATE ${table} SET ${assignments} WHERE rowid = ?`, [...Object.values(changes), row.rowid]);
      }
    }
    await dbRun('COMMIT');
  } catch (error) {
    await dbRun('ROLLBACK');
    throw error;
  }
}

// ==================== EMAIL (nodemailer) ====================
const TEMPLATES_DIR = path.join(__dirname, 'templates');

let transporter = null;
if (process.env.SMTP_USER && process.env.SMTP_PASS) {
  transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST || 'smtp.gmail.com',
    port: Number(process.env.SMTP_PORT) || 587,
    secure: process.env.SMTP_SECURE === 'true',
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS
    }
  });
  console.log('S& SMTP configurado:', process.env.SMTP_HOST || 'smtp.gmail.com');
} else {
  console.warn('a?  SMTP no configurado en .env (SMTP_USER/SMTP_PASS). Los emails solo se mostrarn en consola.');
}

// Escapa valores dinámicos antes de insertarlos en plantillas HTML de correo.
const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char]);

// Sustituye {{variable}} en la plantilla HTML por su valor escapado.
const renderTemplate = (templateName, vars = {}) => {
  const templatePath = path.join(TEMPLATES_DIR, templateName);
  let html = fs.readFileSync(templatePath, 'utf-8');
  for (const [key, value] of Object.entries(vars)) {
    html = html.replaceAll(`{{${key}}}`, escapeHtml(value));
  }
  return html;
};

// Enva un email; nunca lanza (se registra el error y se sigue)
const BOOKING_CONTACT_TEMPLATES = new Set(['booking-confirmed.html', 'booking-confirmation.html', 'booking-cancelled.html']);
const bookingContactText = async () => {
  try {
    const config = await dbGet("SELECT phone FROM salón_config WHERE id = ?", ['main']);
    const phone = String(config?.phone ?? '').trim();
    const digits = phone.replace(/\D/g, '');
    if (/^\+?[\d ()-]+$/.test(phone) && digits.length >= 9 && digits.length <= 15) {
      return 'contáctanos al ' + phone + ' o responde a este correo';
    }
  } catch {
    // A mail can still be sent if the public contact is temporarily unavailable.
  }
  return 'responde a este correo';
};

const sendEmail = async ({ to, subject, templateName, vars }) => {
  if (!to) return { success: false, error: 'Sin destinatario' };
  try {
    const templateVars = BOOKING_CONTACT_TEMPLATES.has(templateName) ? { ...vars, salonContact: await bookingContactText() } : vars;
    const html = renderTemplate(templateName, templateVars);
    if (!transporter) {
      console.log(`x [DEV - sin SMTP] Para: ${to} | Asunto: ${subject}`);
      return { success: false, dev: true };
    }
    await transporter.sendMail({
      from: process.env.SMTP_FROM || `"Bettynails" <${process.env.SMTP_USER}>`,
      to,
      subject,
      html
    });
    console.log(`S& Email enviado a ${to}: ${subject}`);
    return { success: true };
  } catch (err) {
    console.error(`R Error enviando email a ${to}:`, err.message);
    return { success: false, error: err.message };
  }
};

// In-memory SQL helpers (replaces sqlite3 native addon)
const splitTopLevel = (str) => {
  const parts = [];
  let cur = '';
  let depth = 0;
  let inQuote = false;
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch === "'" && str[i - 1] !== '\\') inQuote = !inQuote;
    else if (!inQuote && ch === '(') depth++;
    else if (!inQuote && ch === ')') depth--;
    else if (!inQuote && depth === 0 && ch === ',') {
      parts.push(cur.trim());
      cur = '';
      continue;
    }
    cur += ch;
  }
  if (cur.trim()) parts.push(cur.trim());
  return parts;
};

const resolveToken = (token, params, cursor) => {
  const t = token.trim();
  if (t === '?') return params[cursor.i++];
  if (/^NULL$/i.test(t)) return null;
  if (/^'.*'$/.test(t)) return t.slice(1, -1).replace(/''/g, "'");
  if (/^-?\d+(\.\d+)?$/.test(t)) return Number(t);
  return t;
};

const matchWhere = (row, whereClause, params, cursor) => {
  if (!whereClause) return true;
  const parts = whereClause.split(/\s+AND\s+/i);
  for (const cond of parts) {
    const c = cond.trim();
    let m;
    if ((m = /^UPPER\((\w+)\)\s*=\s*(.+)$/i.exec(c))) {
      const val = resolveToken(m[2], params, cursor);
      if (String(row[m[1]] ?? '').toUpperCase() !== String(val ?? '').toUpperCase()) return false;
    } else if ((m = /^(\w+)\s*!=\s*(.+)$/.exec(c))) {
      const val = resolveToken(m[2], params, cursor);
      if (row[m[1]] == val) return false;
    } else if ((m = /^(\w+)\s*=\s*(.+)$/.exec(c))) {
      const val = resolveToken(m[2], params, cursor);
      if (row[m[1]] != val) return false;
    } else if ((m = /^(\w+)\s+LIKE\s+(.+)$/i.exec(c))) {
      const val = String(resolveToken(m[2], params, cursor) ?? '');
      const rx = new RegExp('^' + val.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*').replace(/_/g, '.') + '$', 'i');
      if (!rx.test(String(row[m[1]] ?? ''))) return false;
    } else if ((m = /^(\w+)\s+IN\s*\((.+)\)$/i.exec(c))) {
      const items = splitTopLevel(m[2]).map(tok => resolveToken(tok, params, cursor));
      if (!items.includes(row[m[1]])) return false;
    }
  }
  return true;
};

const filterRows = (rows, whereClause, params, cursor) => {
  if (!whereClause) return [...rows];
  // Evaluate parameter positions once by binding whereClause tokens firs
  const boundTokens = [];
  const tempCursor = { i: cursor.i };
  const parts = whereClause.split(/\s+AND\s+/i);
  for (const cond of parts) {
    const c = cond.trim();
    const qMatches = c.match(/\?/g) || [];
    for (let k = 0; k < qMatches.length; k++) {
      boundTokens.push(params[tempCursor.i++]);
    }
  }
  cursor.i = tempCursor.i;
  return rows.filter(row => matchWhere(row, whereClause, boundTokens, { i: 0 }));
};

const sortRows = (rows, orderClause) => {
  if (!orderClause) return rows;
  const specs = orderClause.split(',').map(s => {
    const [col, dir] = s.trim().split(/\s+/);
    return { col, desc: /^DESC$/i.test(dir || '') };
  });
  return [...rows].sort((a, b) => {
    for (const { col, desc } of specs) {
      const va = a[col] ?? '';
      const vb = b[col] ?? '';
      if (va < vb) return desc ? 1 : -1;
      if (va > vb) return desc ? -1 : 1;
    }
    return 0;
  });
};

// ==================== SEGURIDAD STAFF ====================
// Autenticacion de la Cabina Staff validada en servidor. El PIN nunca viaja al bundle del frontend.
app.set('trust proxy', process.env.TRUST_PROXY || 'loopback, linklocal, uniquelocal');

const STAFF_PIN = process.env.STAFF_PIN || '';
const STAFF_SESSION_SECRET = process.env.STAFF_SESSION_SECRET || process.env.STAFF_TOKEN_SECRET || crypto.randomBytes(32).toString('hex');
const STAFF_SESSION_MS = (Number(process.env.STAFF_SESSION_HOURS) || 12) * 60 * 60 * 1000;
const LOGIN_MAX_ATTEMPTS = 5;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;

if (!STAFF_PIN) console.warn('[staff] STAFF_PIN no configurado: el acceso Staff queda deshabilitado.');
if (!process.env.STAFF_SESSION_SECRET) console.warn('[staff] STAFF_SESSION_SECRET no configurado: las sesiones se invalidan al reiniciar.');

const revokedStaffTokens = new Map(); // jti -> exp
const staffLoginAttempts = new Map(); // ip -> { count, firstAt, lockedUntil }

const hmac = (value) => crypto.createHmac('sha256', STAFF_SESSION_SECRET).update(String(value)).digest('base64url');
const safeEqual = (a, b) => {
  const ba = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
};

const createStaffToken = () => {
  const payload = Buffer.from(JSON.stringify({
    jti: crypto.randomBytes(16).toString('hex'),
    exp: Date.now() + STAFF_SESSION_MS
  })).toString('base64url');
  return `${payload}.${hmac(payload)}`;
};

const verifyStaffToken = (token) => {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [payload, signature] = token.split('.');
  if (!payload || !signature || !safeEqual(signature, hmac(payload))) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8'));
    if (!data?.jti || typeof data.exp !== 'number' || data.exp < Date.now()) return null;
    if (revokedStaffTokens.has(data.jti)) return null;
    return data;
  } catch {
    return null;
  }
};

const requireStaff = (req, res, next) => {
  const header = req.header('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  const session = verifyStaffToken(token);
  if (!session) return res.status(401).json({ error: 'No autorizado' });
  req.staffSession = session;
  next();
};

// Limpieza periodica de intentos y tokens revocados caducados
setInterval(() => {
  const now = Date.now();
  for (const [jti, exp] of revokedStaffTokens) if (exp < now) revokedStaffTokens.delete(jti);
  for (const [ip, a] of staffLoginAttempts) {
    if ((a.lockedUntil || 0) < now && now - a.firstAt > LOGIN_WINDOW_MS) staffLoginAttempts.delete(ip);
  }
  for (const [ip, a] of bookingRequestAttempts) {
    if (now - a.startedAt > 30 * 60 * 1000) bookingRequestAttempts.delete(ip);
  }
}, 10 * 60 * 1000).unref();

app.post('/api/staff/login', async (req, res) => {
  if (!STAFF_PIN) return res.status(503).json({ error: 'Acceso Staff no configurado en el servidor' });
  const ip = req.ip || 'unknown';
  const now = Date.now();
  let attempt = staffLoginAttempts.get(ip);
  if (!attempt || now - attempt.firstAt > LOGIN_WINDOW_MS) {
    attempt = { count: 0, firstAt: now, lockedUntil: 0 };
  }
  if (attempt.lockedUntil > now) {
    const retryAfter = Math.ceil((attempt.lockedUntil - now) / 1000);
    res.set('Retry-After', String(retryAfter));
    return res.status(429).json({ error: 'Demasiados intentos. Prueba más tarde.', retryAfter });
  }

  const pin = typeof req.body?.pin === 'string' ? req.body.pin : '';
  if (pin && safeEqual(hmac(`pin:${pin}`), hmac(`pin:${STAFF_PIN}`))) {
    staffLoginAttempts.delete(ip);
    return res.json({ success: true, token: createStaffToken(), expiresIn: STAFF_SESSION_MS });
  }

  attempt.count += 1;
  if (attempt.count >= LOGIN_MAX_ATTEMPTS) attempt.lockedUntil = now + LOGIN_WINDOW_MS;
  staffLoginAttempts.set(ip, attempt);
  await new Promise(r => setTimeout(r, 400));
  return res.status(401).json({ error: 'PIN incorrecto', remaining: Math.max(0, LOGIN_MAX_ATTEMPTS - attempt.count) });
});

app.get('/api/staff/session', requireStaff, (req, res) => {
  res.json({ authenticated: true, expiresAt: req.staffSession.exp });
});

app.post('/api/staff/logout', requireStaff, (req, res) => {
  revokedStaffTokens.set(req.staffSession.jti, req.staffSession.exp);
  res.json({ success: true });
});

// ==================== CONTENIDOS DE LA WEB ====================
// Textos editables desde Staff > Contenidos. Los valores por defecto reproducen la portada actual.
const SITE_CONTENT_MAX_LENGTH = 1000;

const loadSiteContent = async () => {
  const rows = await dbAll('SELECT key, value, updatedAt FROM site_content');
  const content = { ...SITE_CONTENT_DEFAULTS };
  let updatedAt = null;
  for (const row of rows) {
    if (Object.prototype.hasOwnProperty.call(SITE_CONTENT_DEFAULTS, row.key) && typeof row.value === 'string') {
      if (row.key === 'web_theme' && !isTheme(row.value)) continue;
      content[row.key] = row.value;
      if (!updatedAt || row.updatedAt > updatedAt) updatedAt = row.updatedAt;
    }
  }
  return { content, defaults: SITE_CONTENT_DEFAULTS, updatedAt };
};

app.get('/api/content', async (req, res) => {
  try {
    res.json(await loadSiteContent());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/content', requireStaff, async (req, res) => {
  try {
    const incoming = req.body?.content;
    if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) {
      return res.status(400).json({ error: 'Formato no válido' });
    }
    const updates = [];
    for (const [key, raw] of Object.entries(incoming)) {
      if (!Object.prototype.hasOwnProperty.call(SITE_CONTENT_DEFAULTS, key)) continue;
      if (typeof raw !== 'string') return res.status(400).json({ error: `El campo ${key} debe ser texto` });
      const value = raw.trim();
      if (refreshPublicText(value) !== value) return res.status(400).json({ error: 'Revisa la marca o el contacto anterior antes de publicar.' });
      if (key === 'web_theme' && !isTheme(value)) return res.status(400).json({ error: 'Elige una apariencia disponible.' });
      if (value.length > SITE_CONTENT_MAX_LENGTH) return res.status(400).json({ error: `El campo ${key} supera ${SITE_CONTENT_MAX_LENGTH} caracteres` });
      if (['instagram_url', 'facebook_url', 'tiktok_url'].includes(key) && value && !/^https:\/\/[^\s]+$/i.test(value)) {
        return res.status(400).json({ error: 'Los enlaces de redes sociales deben empezar por https://' });
      }
      updates.push([key, value]);
    }
    const now = new Date().toISOString();
    for (const [key, value] of updates) {
      // Vacio o igual al valor por defecto => se elimina y se usa el texto por defecto
      if (!value || value === SITE_CONTENT_DEFAULTS[key]) {
        await dbRun('DELETE FROM site_content WHERE key = ?', [key]);
      } else {
        await dbRun(
          'INSERT INTO site_content (key, value, updatedAt) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updatedAt = excluded.updatedAt',
          [key, value, now]
        );
      }
    }
    res.json({ success: true, ...(await loadSiteContent()) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Crear tablas al iniciar
const initDatabase = async () => {
  try {
    // Migra el nombre histórico de la tabla, que se creó con texto mal codificado.
    // Conserva todas sus filas y evita crear una tabla nueva vacía en instalaciones existentes.
    // Detecta la tabla antigua por su representación UTF-8 hexadecimal, no por
    // una cadena mojibake susceptible de quedar doblemente escapada al desplegar.
    const legacySalonTableHex = '73616CC383C2B36E5F636F6E666967';
    const salonTableName = 'sal' + String.fromCharCode(0xF3) + 'n_config';
    const salonTableHex = Buffer.from(salonTableName, 'utf8').toString('hex').toUpperCase();
    const salonTables = await dbAll(
      "SELECT name, hex(name) AS nameHex FROM sqlite_master WHERE type = 'table' AND hex(name) IN (?, ?)",
      [legacySalonTableHex, salonTableHex]
    );
    const legacySalonTable = salonTables.find((table) => table.nameHex === legacySalonTableHex);
    const hasCorrectSalonTable = salonTables.some((table) => table.nameHex === salonTableHex);
    if (legacySalonTable && hasCorrectSalonTable) {
      throw new Error('Existen las tablas antigua y nueva de configuración del salón. Se detiene el arranque para evitar pérdida de datos.');
    }
    if (legacySalonTable) {
      const quotedLegacyName = String(legacySalonTable.name).replace(/"/g, '""');
      await dbRun('ALTER TABLE "' + quotedLegacyName + '" RENAME TO "' + salonTableName + '"');
      console.log('Migrada la tabla de configuración del salón a su nombre UTF-8 correcto.');
    }
    // Tareas internas de cabina (pedidos, recordatorios y seguimiento).
    await dbRun(`
      CREATE TABLE IF NOT EXISTS staff_tasks (
        id TEXT PRIMARY KEY, title TEXT NOT NULL, details TEXT, dueDate TEXT,
        status TEXT NOT NULL DEFAULT 'Pendiente', createdAt TEXT NOT NULL, updatedAt TEXT NOT NULL
      )
    `);
    await dbRun('CREATE INDEX IF NOT EXISTS idx_staff_tasks_status_due ON staff_tasks(status, dueDate)');

    // Ofertas, bonos regalo y campañas: tablas nuevas, sin alterar los registros existentes.
    await dbRun(`CREATE TABLE IF NOT EXISTS offers (
      id TEXT PRIMARY KEY, title TEXT NOT NULL, description TEXT, badge TEXT,
      discountType TEXT NOT NULL DEFAULT 'text', discountValue TEXT,
      startDate TEXT, endDate TEXT, active INTEGER NOT NULL DEFAULT 0,
      showOnHome INTEGER NOT NULL DEFAULT 0, createdAt TEXT NOT NULL, updatedAt TEXT NOT NULL
    )`);
    await dbRun('CREATE INDEX IF NOT EXISTS idx_offers_public ON offers(active, showOnHome, startDate, endDate)');
    await dbRun(`CREATE TABLE IF NOT EXISTS gift_vouchers (
      id TEXT PRIMARY KEY, code TEXT UNIQUE NOT NULL, purchaserName TEXT, recipientName TEXT,
      recipientEmail TEXT, message TEXT, initialAmount REAL NOT NULL, balance REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'Activo', expiresAt TEXT, createdAt TEXT NOT NULL, updatedAt TEXT NOT NULL
    )`);
    await dbRun('CREATE INDEX IF NOT EXISTS idx_gift_vouchers_code ON gift_vouchers(code)');
    await dbRun(`CREATE TABLE IF NOT EXISTS gift_voucher_transactions (
      id TEXT PRIMARY KEY, voucherId TEXT NOT NULL, amount REAL NOT NULL, type TEXT NOT NULL,
      note TEXT, createdAt TEXT NOT NULL, FOREIGN KEY(voucherId) REFERENCES gift_vouchers(id)
    )`);
    await dbRun('CREATE INDEX IF NOT EXISTS idx_voucher_transactions_voucher ON gift_voucher_transactions(voucherId, createdAt)');
    await dbRun(`CREATE TABLE IF NOT EXISTS marketing_campaigns (
      id TEXT PRIMARY KEY, title TEXT NOT NULL, caption TEXT NOT NULL, channel TEXT NOT NULL DEFAULT 'Instagram',
      status TEXT NOT NULL DEFAULT 'Borrador', scheduledAt TEXT, galleryId TEXT,
      instagramEnabled INTEGER NOT NULL DEFAULT 0, consentConfirmed INTEGER NOT NULL DEFAULT 0,
      createdAt TEXT NOT NULL, updatedAt TEXT NOT NULL
    )`);
    await dbRun('CREATE INDEX IF NOT EXISTS idx_marketing_campaigns_status ON marketing_campaigns(status, updatedAt)');

    // Tabla de citas
    await dbRun(`
      CREATE TABLE IF NOT EXISTS appointments (
        id TEXT PRIMARY KEY,
        locator TEXT UNIQUE,
        serviceIds TEXT,
        addonIds TEXT,
        specialistId TEXT,
        date TEXT,
        time TEXT,
        totalPrice REAL,
        totalDuration INTEGER,
        clientName TEXT,
        clientPhone TEXT,
        clientEmail TEXT,
        status TEXT,
        notes TEXT,
        createdAt TEXT,
        updatedAt TEXT
      )
    `);

    await ensureColumn('appointments', 'lastActionSource', 'TEXT');
    await ensureColumn('appointments', 'lastActionAt', 'TEXT');
    for (const field of ['noticeConfirmed','noticePending','privacyAcceptedAt','privacyPolicyVersion']) await ensureColumn('appointments', field, 'TEXT');

    // Tabla de diseños personalizados
    await dbRun(`
      CREATE TABLE IF NOT EXISTS custom_designs (
        id TEXT PRIMARY KEY,
        code TEXT UNIQUE,
        clientName TEXT,
        clientPhone TEXT,
        clientEmail TEXT,
        shape TEXT,
        notes TEXT,
        imageBase64 TEXT,
        status TEXT,
        createdAt TEXT,
        updatedAt TEXT
      )
    `);

    // Tabla de configuración del salón
    await dbRun(`
      CREATE TABLE IF NOT EXISTS salón_config (
        id TEXT PRIMARY KEY,
        name TEXT,
        description TEXT,
        phone TEXT,
        email TEXT,
        address TEXT,
        hours TEXT,
        logo TEXT,
        coverPhoto TEXT,
        primaryColor TEXT,
        accentColor TEXT,
        backgroundColor TEXT,
        whatsapp TEXT,
        calendarPublic INTEGER DEFAULT 1,
        workingHours TEXT,
        blockedSlots TEXT,
        vacations TEXT,
        nailShapes TEXT,
        nailLengths TEXT,
        nailStyles TEXT,
        products TEXT,
        dashboardModules TEXT,
        updatedAt TEXT
      )
    `);

    // Migración segura para instalaciones existentes
    await ensureColumn('salón_config', 'whatsapp', 'TEXT');
    await ensureColumn('salón_config', 'calendarPublic', 'INTEGER DEFAULT 1');
    await ensureColumn('salón_config', 'workingHours', 'TEXT');
    await ensureColumn('salón_config', 'blockedSlots', 'TEXT');
    await ensureColumn('salón_config', 'vacations', 'TEXT');
    await ensureColumn('salón_config', 'nailShapes', 'TEXT');
    await ensureColumn('salón_config', 'nailLengths', 'TEXT');
    await ensureColumn('salón_config', 'nailStyles', 'TEXT');
    await ensureColumn('salón_config', 'products', 'TEXT');
    await ensureColumn('salón_config', 'dashboardModules', 'TEXT');
    await ensureColumn('salón_config', 'legalTitular', 'TEXT');
    await ensureColumn('salón_config', 'legalNif', 'TEXT');
    await ensureColumn('salón_config', 'legalAddress', 'TEXT');
    await ensureColumn('salón_config', 'legalEmail', 'TEXT');
    await ensureColumn('salón_config', 'legalPhone', 'TEXT');
    await ensureColumn('salón_config', 'legalRegistry', 'TEXT');
    await ensureColumn('salón_config', 'legalCustomNotice', 'TEXT');
    await ensureColumn('salón_config', 'privacyCustomText', 'TEXT');
    await ensureColumn('salón_config', 'cookiesCustomText', 'TEXT');

    // Tabla de servicios
    await dbRun(`
      CREATE TABLE IF NOT EXISTS services (
        id TEXT PRIMARY KEY,
        name TEXT,
        duration INTEGER,
        price REAL,
        description TEXT,
        active INTEGER
      )
    `);

    // Campos editoriales del catálogo público (migración segura)
    await ensureColumn('services', 'category', 'TEXT');
    await ensureColumn('services', 'shortDescription', 'TEXT');
    await ensureColumn('services', 'longDescription', 'TEXT');
    await ensureColumn('services', 'featured', 'INTEGER DEFAULT 0');
    await ensureColumn('services', 'sortOrder', 'INTEGER DEFAULT 0');
    await ensureColumn('services', 'instagramSource', 'TEXT');
    await ensureColumn('services', 'icon', 'TEXT');
    await ensureColumn('services', 'updatedAt', 'TEXT');
    await ensureColumn('services', 'approvalRequired', 'INTEGER');

    // Tabla de especialistas
    await dbRun(`
      CREATE TABLE IF NOT EXISTS specialists (
        id TEXT PRIMARY KEY,
        name TEXT,
        role TEXT,
        photo TEXT,
        description TEXT,
        active INTEGER
      )
    `);

    // Solicitudes de cancelación: la reserva solo cambia tras decisión del salón.
    await dbRun(`
      CREATE TABLE IF NOT EXISTS cancellation_requests (
        id TEXT PRIMARY KEY, appointmentId TEXT NOT NULL, locator TEXT NOT NULL,
        clientName TEXT, clientPhone TEXT, clientEmail TEXT, reason TEXT,
        status TEXT NOT NULL DEFAULT 'Pendiente', createdAt TEXT NOT NULL,
        decidedAt TEXT, decisionNotes TEXT
      )
    `);
    await dbRun('CREATE INDEX IF NOT EXISTS idx_cancellation_requests_status ON cancellation_requests(status, createdAt)');

    // CRM: fichas de clientes y facturas con datos históricos del emisor y receptor.
    await dbRun(`
      CREATE TABLE IF NOT EXISTS crm_customers (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, phone TEXT, email TEXT, taxId TEXT,
        address TEXT, postalCode TEXT, city TEXT, notes TEXT,
        createdAt TEXT NOT NULL, updatedAt TEXT NOT NULL
      )
    `);
    await dbRun('CREATE INDEX IF NOT EXISTS idx_crm_customers_phone ON crm_customers(phone)');
    await dbRun('CREATE INDEX IF NOT EXISTS idx_crm_customers_email ON crm_customers(email)');
    await ensureColumn('crm_customers', 'marketingConsent', 'INTEGER NOT NULL DEFAULT 0');
    await ensureColumn('crm_customers', 'marketingConsentAt', 'TEXT');
    await ensureColumn('crm_customers', 'marketingConsentSource', 'TEXT');
    await dbRun(`
      CREATE TABLE IF NOT EXISTS crm_invoices (
        id TEXT PRIMARY KEY, number TEXT UNIQUE NOT NULL, issueDate TEXT NOT NULL,
        customerId TEXT, appointmentId TEXT, status TEXT NOT NULL DEFAULT 'Borrador',
        issuerName TEXT NOT NULL, issuerTaxId TEXT NOT NULL, issuerAddress TEXT NOT NULL,
        issuerPostalCode TEXT, issuerCity TEXT, issuerEmail TEXT,
        customerName TEXT NOT NULL, customerTaxId TEXT, customerAddress TEXT,
        customerPostalCode TEXT, customerCity TEXT, customerEmail TEXT,
        description TEXT NOT NULL, quantity REAL NOT NULL DEFAULT 1,
        unitPrice REAL NOT NULL, taxRate REAL NOT NULL DEFAULT 21,
        subtotal REAL NOT NULL, taxAmount REAL NOT NULL, total REAL NOT NULL,
        paymentMethod TEXT, paidAt TEXT, notes TEXT,
        createdAt TEXT NOT NULL, updatedAt TEXT NOT NULL
      )
    `);
    await dbRun('CREATE INDEX IF NOT EXISTS idx_crm_invoices_date ON crm_invoices(issueDate DESC)');


    // Tabla de solicitudes de cita
    await dbRun(`
      CREATE TABLE IF NOT EXISTS booking_requests (
        id TEXT PRIMARY KEY,
        clientName TEXT,
        clientPhone TEXT,
        clientEmail TEXT,
        serviceType TEXT,
        preferredDate TEXT,
        preferredTime TEXT,
        notes TEXT,
        status TEXT,
        createdAt TEXT,
        respondedAt TEXT
      )
    `);
    await ensureColumn('booking_requests', 'privacyAcceptedAt', 'TEXT');
    await ensureColumn('booking_requests', 'privacyPolicyVersion', 'TEXT');

    // Tabla de galera
    await dbRun(`
      CREATE TABLE IF NOT EXISTS gallery (
        id TEXT PRIMARY KEY,
        photoBase64 TEXT,
        title TEXT,
        caption TEXT,
        uploadedAt TEXT,
        displayOrder INTEGER
      )
    `);

    // Tabla de contenidos editables de la web (Staff > Contenidos)
    await dbRun(`
      CREATE TABLE IF NOT EXISTS site_content (
        key TEXT PRIMARY KEY,
        value TEXT,
        updatedAt TEXT
      )
    `);

    // Semilla inicial: una sola cabina/especialista y catálogo real del proyecto.
    const serviceCount = await dbGet('SELECT COUNT(*) AS c FROM services');
    if (Number(serviceCount?.c || 0) === 0) {
      const seedServices = [
        ['diseno-laminado-cejas', 'Diseño y laminado de cejas', 'cejas', 'brows', 'Diseño personalizado y laminado para unas cejas definidas y duraderas.', 1],
        ['manicura', 'Manicura', 'manicura', 'manicure', 'Manicura con acabados impecables: francesa, diseños y decoración.', 2],
        ['pedicura', 'Pedicura', 'pedicura', 'pedicure', 'Pies cuidados, suaves y con un esmaltado que enamora.', 3]
      ];
      for (const [id, name, category, icon, description, sortOrder] of seedServices) {
        await dbRun(
          'INSERT INTO services (id, name, duration, price, description, shortDescription, category, icon, featured, sortOrder, instagramSource, updatedAt, active) VALUES (?, ?, 60, 20, ?, ?, ?, ?, 1, ?, ?, ?, 1)',
          [id, name, description, description, category, icon, sortOrder, '', new Date().toISOString()]
        );
      }
    }

    // Normaliza textos históricos que pudieron guardarse con codificación defectuosa.
    // Se ejecuta en cada arranque para corregir también instalaciones ya existentes.
    await dbRun('UPDATE specialists SET name = ?, description = ? WHERE id = ?', ['Cualquiera disponible', 'Asignación automática a la cabina disponible.', 'any']);

    const specialistCount = await dbGet('SELECT COUNT(*) AS c FROM specialists');
    if (Number(specialistCount?.c || 0) === 0) {
      await dbRun(
        'INSERT INTO specialists (id, name, role, photo, description, active) VALUES (?, ?, ?, ?, ?, 1)',
        ['any', 'Cualquiera disponible', 'Equipo Bettynails', '', 'Asignación automática a la cabina disponible.']
      );
    }

    const configCount = await dbGet('SELECT COUNT(*) AS c FROM salón_config');
    if (Number(configCount?.c || 0) === 0) {
      const defaultHours = [
        { day: 'Lunes', open: '09:00', breakStart: '13:00', breakEnd: '17:00', close: '20:00', enabled: true },
        { day: 'Martes', open: '09:00', breakStart: '13:00', breakEnd: '17:00', close: '20:00', enabled: true },
        { day: 'Miércoles', open: '09:00', breakStart: '13:00', breakEnd: '17:00', close: '20:00', enabled: true },
        { day: 'Jueves', open: '09:00', breakStart: '13:00', breakEnd: '17:00', close: '20:00', enabled: true },
        { day: 'Viernes', open: '09:00', breakStart: '13:00', breakEnd: '17:00', close: '20:00', enabled: true },
        { day: 'Sábado', open: '09:00', breakStart: '13:00', breakEnd: '17:00', close: '20:00', enabled: true },
        { day: 'Domingo', open: '10:00', close: '14:00', enabled: false }
      ];
      await dbRun(
        `INSERT INTO salón_config
         (id, name, description, phone, email, address, hours, logo, coverPhoto,
          primaryColor, accentColor, backgroundColor, whatsapp, calendarPublic,
          workingHours, blockedSlots, vacations, nailShapes, nailLengths, nailStyles, products, updatedAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          'main', 'Bettynails',
          'Estética y Bienestar · Diseño y laminado de cejas · Manicura · Pedicura · Tu belleza, nuestra pasión',
          '', '', '',
          'Lunes a sábado · 09:00–13:00 y 17:00–20:00',
          'monogram', '', '#401824', '#88213C', '#FFFAF6', '',
          1, JSON.stringify(defaultHours), JSON.stringify([]), JSON.stringify([]),
          JSON.stringify([]),
          JSON.stringify([]),
          JSON.stringify([]),
          JSON.stringify([]), new Date().toISOString()
        ]
      );
    }

    // Solo sustituir el catálogo de prueba completo, nunca ajustes posteriores de Staff.
    const demo = await dbGet(`SELECT COUNT(*) AS matches, (SELECT COUNT(*) FROM services WHERE active=1) AS activeCount FROM services WHERE active=1 AND (
      (id='diseno-laminado-cejas' AND duration=1 AND price=10) OR
      (id='manicura' AND duration=2 AND price=20) OR
      (id='pedicura' AND duration=3 AND price=30))`);
    if (demo.matches === 3 && demo.activeCount === 3) {
      const current = await dbGet("SELECT workingHours FROM salón_config WHERE id='main'");
      const days = JSON.parse(current?.workingHours || '[]');
      if (Array.isArray(days) && days.length) {
        const updated = days.map(h => h.enabled === false ? h : {...h, open:'09:00', breakStart:'13:00', breakEnd:'17:00', close:'20:00'});
        const label = updated.filter(h => h.enabled !== false).map(h => h.day).join(', ');
        await dbRun('BEGIN IMMEDIATE');
        try {
          await dbRun("UPDATE salón_config SET workingHours=?, hours=? WHERE id='main'", [JSON.stringify(updated), label ? label + ' · 09:00–13:00 y 17:00–20:00' : 'Cerrado']);
          await dbRun("UPDATE services SET duration=60, price=20, updatedAt=? WHERE id IN ('diseno-laminado-cejas','manicura','pedicura')", [new Date().toISOString()]);
          await dbRun('COMMIT');
        } catch (error) {
          await dbRun('ROLLBACK');
          throw error;
        }
      }
    }

    // Repara textos históricos almacenados con UTF-8 interpretado como Latin-1/Windows-1252.
    // Solo recorre columnas TEXT y actualiza filas cuyo contenido realmente cambia.
    const userTables = await dbAll("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'");
    let repairedTextValues = 0;
    for (const { name: tableName } of userTables) {
      const quotedTable = '"' + String(tableName).replace(/"/g, '""') + '"';
      const columns = await dbAll('PRAGMA table_info(' + quotedTable + ')');
      for (const column of columns.filter((item) => /TEXT/i.test(String(item.type || '')))) {
        const quotedColumn = '"' + String(column.name).replace(/"/g, '""') + '"';
        const rows = await dbAll(
          'SELECT rowid AS __rowid__, ' + quotedColumn + ' AS __value FROM ' + quotedTable +
          ' WHERE typeof(' + quotedColumn + ") = 'text' AND (" + quotedColumn + " LIKE '%Ã%' OR " + quotedColumn + " LIKE '%Â%' OR " + quotedColumn + " LIKE '%â%')"
        );
        for (const row of rows) {
          const repaired = repairMojibake(row.__value);
          if (repaired !== row.__value) {
            await dbRun('UPDATE ' + quotedTable + ' SET ' + quotedColumn + ' = ? WHERE rowid = ?', [repaired, row.__rowid__]);
            repairedTextValues += 1;
          }
        }
      }
    }
    if (repairedTextValues) console.log('Textos históricos corregidos:', repairedTextValues);

    await updateSalonBrand();
    console.log('Base de datos inicializada correctamente');
  } catch (err) {
    console.error('Error inicializando BD:', err);
    throw err;
  }
};

// ==================== RUTAS API ====================


/* ==================== CRM ==================== */
app.get('/api/crm/customers', requireStaff, async (req, res) => {
  try {
    const appointments = await dbAll('SELECT * FROM appointments');
    const customers = await dbAll('SELECT * FROM crm_customers');
    for (const appt of appointments) {
      const phone=String(appt.clientPhone||'').trim(), email=String(appt.clientEmail||'').trim(); if(!phone&&!email) continue;
      const exists=customers.some(c=>(phone&&c.phone===phone)||(email&&String(c.email||'').toLowerCase()===email.toLowerCase()));
      if(!exists){ const id='legacy_'+crypto.createHash('sha256').update(phone||email).digest('hex').slice(0,16), now=new Date().toISOString(); await dbRun('INSERT OR IGNORE INTO crm_customers (id,name,phone,email,taxId,address,postalCode,city,notes,createdAt,updatedAt) VALUES (?,?,?,?,?,?,?,?,?,?,?)',[id,appt.clientName||'Cliente',phone,email,'','','','','',appt.createdAt||now,now]); customers.push({id,name:appt.clientName||'Cliente',phone,email,taxId:'',address:'',postalCode:'',city:'',notes:'',createdAt:appt.createdAt||now,updatedAt:now}); }
    }
    const rows=customers.map(c=>{const matched=appointments.filter(a=>(c.phone&&c.phone===a.clientPhone)||(c.email&&String(c.email).toLowerCase()===String(a.clientEmail||'').toLowerCase())); const dates=matched.map(a=>a.date).filter(Boolean).sort(); const completedSpend=matched.reduce((sum,a)=>sum+(a.status==='Completada'?Number(a.totalPrice||0):0),0); return {...c,appointmentCount:matched.length,lastAppointment:dates.length?dates[dates.length-1]:null,completedSpend};}).sort((a,b)=>String(a.name||'').localeCompare(String(b.name||''),'es',{sensitivity:'base'}));
    res.json(rows);
  } catch(err){res.status(500).json({error:err.message});}
});

app.post('/api/crm/customers', requireStaff, async (req, res) => {
  try {
    const b = req.body || {};
    const name = String(b.name || '').trim().slice(0, 120);
    if (!name) return res.status(400).json({ error: 'El nombre del cliente es obligatorio.' });
    const id = b.id || 'cli_' + crypto.randomBytes(8).toString('hex');
    const now = new Date().toISOString();
    const existing = await dbGet('SELECT marketingConsentAt FROM crm_customers WHERE id = ?', [id]);
    const marketingConsent = b.marketingConsent === true || b.marketingConsent === 1 ? 1 : 0;
    const consentAt = marketingConsent ? (existing?.marketingConsentAt || now) : null;
    const consentSource = marketingConsent ? String(b.marketingConsentSource || 'No especificado').trim().slice(0, 80) : '';
    const values = [name, String(b.phone || '').trim().slice(0, 40), String(b.email || '').trim().slice(0, 150), String(b.taxId || '').trim().slice(0, 30), String(b.address || '').trim().slice(0, 200), String(b.postalCode || '').trim().slice(0, 12), String(b.city || '').trim().slice(0, 100), String(b.notes || '').trim().slice(0, 2000)];
    await dbRun(`INSERT INTO crm_customers (id,name,phone,email,taxId,address,postalCode,city,notes,marketingConsent,marketingConsentAt,marketingConsentSource,createdAt,updatedAt)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET
      name=excluded.name, phone=excluded.phone, email=excluded.email, taxId=excluded.taxId,
      address=excluded.address, postalCode=excluded.postalCode, city=excluded.city, notes=excluded.notes,
      marketingConsent=excluded.marketingConsent, marketingConsentAt=excluded.marketingConsentAt,
      marketingConsentSource=excluded.marketingConsentSource, updatedAt=excluded.updatedAt`,
      [id, ...values, marketingConsent, consentAt, consentSource, now, now]);
    res.json({ success: true, id });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.get('/api/crm/invoices', requireStaff, async (req, res) => {
  try { res.json(await dbAll('SELECT * FROM crm_invoices ORDER BY issueDate DESC, createdAt DESC')); }
  catch (err) { res.status(500).json({ error: err.message }); }
});

app.post('/api/crm/invoices', requireStaff, async (req, res) => {
  try {
    const b = req.body || {};
    const required = ['issuerName','issuerTaxId','issuerAddress','customerName','description'];
    if (required.some(k => !String(b[k] || '').trim())) return res.status(400).json({ error: 'Completa los datos fiscales del emisor, el cliente y el concepto.' });
    const quantity = Number(b.quantity || 1), unitPrice = Number(b.unitPrice), taxRate = Number(b.taxRate);
    if (!Number.isFinite(quantity) || quantity <= 0 || quantity > 10000 || !Number.isFinite(unitPrice) || unitPrice < 0 || !Number.isFinite(taxRate) || taxRate < 0 || taxRate > 100) return res.status(400).json({ error: 'Cantidad, precio o tipo impositivo no válidos.' });
    const subtotal = Math.round(quantity * unitPrice * 100) / 100;
    const taxAmount = Math.round(subtotal * taxRate) / 100;
    const total = Math.round((subtotal + taxAmount) * 100) / 100;
    const issueDate = String(b.issueDate || new Date().toISOString().slice(0,10));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(issueDate)) return res.status(400).json({ error: 'Fecha de factura no válida.' });
    const year = issueDate.slice(0,4);
    const count = await dbGet('SELECT COUNT(*) AS n FROM crm_invoices WHERE number LIKE ?', [year + '-%']);
    const number = year + '-' + String((count?.n || 0) + 1).padStart(4, '0');
    const id = 'inv_' + crypto.randomBytes(10).toString('hex');
    const now = new Date().toISOString();
    const status = b.status === 'Emitida' ? 'Emitida' : 'Borrador';
    await dbRun(`INSERT INTO crm_invoices
      (id,number,issueDate,customerId,appointmentId,status,issuerName,issuerTaxId,issuerAddress,issuerPostalCode,issuerCity,issuerEmail,
       customerName,customerTaxId,customerAddress,customerPostalCode,customerCity,customerEmail,description,quantity,unitPrice,taxRate,subtotal,taxAmount,total,paymentMethod,paidAt,notes,createdAt,updatedAt)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [id,number,issueDate,b.customerId || null,b.appointmentId || null,status,
       String(b.issuerName).trim(),String(b.issuerTaxId).trim(),String(b.issuerAddress).trim(),b.issuerPostalCode || '',b.issuerCity || '',b.issuerEmail || '',
       String(b.customerName).trim(),b.customerTaxId || '',b.customerAddress || '',b.customerPostalCode || '',b.customerCity || '',b.customerEmail || '',
       String(b.description).trim().slice(0,500),quantity,unitPrice,taxRate,subtotal,taxAmount,total,b.paymentMethod || '',null,String(b.notes || '').slice(0,1000),now,now]);
    res.status(201).json({ success: true, id, number, subtotal, taxAmount, total, status });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.put('/api/crm/invoices/:id/status', requireStaff, async (req, res) => {
  try {
    const status = String(req.body.status || '');
    if (!['Borrador','Emitida','Cobrada','Anulada'].includes(status)) return res.status(400).json({ error: 'Estado de factura no válido.' });
    const invoice = await dbGet('SELECT * FROM crm_invoices WHERE id = ?', [req.params.id]);
    if (!invoice) return res.status(404).json({ error: 'Factura no encontrada.' });
    if (invoice.status === 'Anulada') return res.status(409).json({ error: 'Una factura anulada no se puede reactivar.' });
    const now = new Date().toISOString();
    await dbRun('UPDATE crm_invoices SET status = ?, paidAt = ?, updatedAt = ? WHERE id = ?', [status, status === 'Cobrada' ? now : invoice.paidAt, now, req.params.id]);
    res.json({ success: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// TAREAS DE CABINA
app.get('/api/staff/tasks', requireStaff, async (req, res) => {
  try {
    const tasks = await dbAll("SELECT * FROM staff_tasks ORDER BY CASE status WHEN 'Pendiente' THEN 0 WHEN 'En curso' THEN 1 ELSE 2 END, COALESCE(dueDate, '9999-12-31'), createdAt DESC");
    res.json(tasks);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.post('/api/staff/tasks', requireStaff, async (req, res) => {
  try {
    const { id, title, details = '', dueDate = '' } = req.body || {};
    if (!String(title || '').trim()) return res.status(400).json({ error: 'Escribe un título para la tarea.' });
    const taskId = String(id || `task_${Date.now()}`);
    const now = new Date().toISOString();
    await dbRun('INSERT INTO staff_tasks (id, title, details, dueDate, status, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?, ?)', [taskId, String(title).trim(), String(details).trim(), String(dueDate), 'Pendiente', now, now]);
    res.json({ success: true, id: taskId });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.put('/api/staff/tasks/:id', requireStaff, async (req, res) => {
  try {
    const { title, details, dueDate, status } = req.body || {};
    const current = await dbGet('SELECT * FROM staff_tasks WHERE id = ?', [req.params.id]);
    if (!current) return res.status(404).json({ error: 'Tarea no encontrada.' });
    const nextStatus = ['Pendiente', 'En curso', 'Completada'].includes(status) ? status : current.status;
    await dbRun('UPDATE staff_tasks SET title = ?, details = ?, dueDate = ?, status = ?, updatedAt = ? WHERE id = ?', [title === undefined ? current.title : String(title).trim(), details === undefined ? current.details : String(details).trim(), dueDate === undefined ? current.dueDate : String(dueDate), nextStatus, new Date().toISOString(), req.params.id]);
    res.json({ success: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.delete('/api/staff/tasks/:id', requireStaff, async (req, res) => {
  try { await dbRun('DELETE FROM staff_tasks WHERE id = ?', [req.params.id]); res.json({ success: true }); }
  catch (err) { res.status(500).json({ error: err.message }); }
});

// CITAS
app.get('/api/appointments', requireStaff, async (req, res) => {
  try {
    const appointments = await dbAll('SELECT * FROM appointments ORDER BY date DESC, time DESC');
    res.json(appointments.map(a => ({
      ...a,
      serviceIds: JSON.parse(a.serviceIds || '[]'),
      addonIds: JSON.parse(a.addonIds || '[]')
    })));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/appointments', requireStaff, async (req, res) => {
  try {
    const { id, locator, serviceIds, addonIds = [], date, time, clientName, clientPhone, clientEmail, notes } = req.body;
    if (!Array.isArray(serviceIds) || !serviceIds.length || !Array.isArray(addonIds) ||
        !isDateStr(date) || toMinutes(time) === null || isPastAppointment({date,time})) {
      return res.status(400).json({error: 'Revisa la fecha, la hora y el servicio.'});
    }
    const result = await withBookingLock(async () => {
      const details = await loadServices([...serviceIds, ...addonIds]);
      if (details.error) return {error: details.error};
      const { totalPrice, totalDuration } = details;
      const requested = req.body.specialistId;
      const slots = await computeSlots({date, duration: totalDuration,
        specialistId: requested && requested !== 'any' ? requested : null, staff: true});
      const specialistId = slots.find(slot => slot.time === time)?.specialistIds[0];
      if (!specialistId) return {error: 'Horario ocupado o fuera de jornada. Revisa la agenda y el especialista.'};
      await dbRun(
        `INSERT INTO appointments
         (id, locator, serviceIds, addonIds, specialistId, date, time, totalPrice, totalDuration, clientName, clientPhone, clientEmail, status, notes, createdAt, updatedAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [id, locator, JSON.stringify(serviceIds), JSON.stringify(addonIds), specialistId, date, time, totalPrice, totalDuration, clientName, clientPhone, clientEmail, 'Confirmada', notes || '', new Date().toISOString(), new Date().toISOString()]
      );
      return {totalPrice, totalDuration, specialistId};
    });
    if (result.error) return res.status(409).json(result);
    const {totalPrice} = result;
    sendEmail({
      to: clientEmail,
      subject: `Tu cita está confirmada · Localizador ${locator} · Bettynails`,
      templateName: 'booking-confirmed.html',
      vars: { clientName, locator, date, time, totalPrice: totalPrice ?? 0 }
    });

    res.json({ success: true, id, ...result });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/appointments/:id', requireStaff, async (req, res) => {
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const hasStatus = Object.hasOwn(body, 'status');
    const hasNotes = Object.hasOwn(body, 'notes');
    if ((!hasStatus && !hasNotes) ||
        (hasStatus && !['Pendiente', 'Confirmada', 'Completada', 'Cancelada'].includes(body.status)) ||
        (hasNotes && body.notes !== null && typeof body.notes !== 'string')) {
      return res.status(400).json({ error: 'Estado o notas no válidos.' });
    }
    const result = await withBookingLock(async () => {
      const current = await dbGet('SELECT * FROM appointments WHERE id = ?', [req.params.id]);
      if (!current) return { statusCode: 404, error: 'Cita no encontrada.' };
      const target = hasStatus ? body.status : current.status;
      if (current.status === 'Pendiente' && target === 'Completada') return {statusCode:409,error:'Primero debes confirmar la solicitud.'};
      if (target === 'Pendiente' && current.status !== 'Pendiente') return {statusCode:409,error:'No se puede volver al estado Pendiente.'};
      if (current.status === 'Cancelada' && target !== 'Cancelada') {
        return { statusCode: 409, error: 'Una cita cancelada no puede reactivarse. Crea una reserva nueva.' };
      }
      if (current.status === target && (!hasNotes || (body.notes ?? '') === current.notes)) {
        return { success: true };
      }
      const updated = await dbRun(
        'UPDATE appointments SET status = ?, notes = CASE WHEN ? THEN ? ELSE notes END, lastActionSource = ?, lastActionAt = ?, updatedAt = ? WHERE id = ? AND status IS ?',
        [target, hasNotes ? 1 : 0, String(body.notes ?? '').slice(0,1000), 'staff', new Date().toISOString(), new Date().toISOString(), req.params.id, current.status]
      );
      if (!updated.changes) return { statusCode: 409, error: 'La cita ha cambiado. Actualiza la lista.' };
      const changed = current.status !== target;
      const confirmation = changed && current.status === 'Pendiente' && target === 'Confirmada';
      const cancellation = changed && target === 'Cancelada';
      let notification = null, managerNotification = null;
      if ((confirmation || cancellation) && current.clientEmail) {
        const sent = await sendEmail({
          to: current.clientEmail,
          subject: confirmation ? 'Tu cita está confirmada · ' + current.locator + ' · Bettynails' : 'Tu cita ' + current.locator + ' ha sido cancelada · Bettynails',
          templateName: confirmation ? 'booking-confirmed.html' : 'booking-cancelled.html',
          vars:{clientName:current.clientName,locator:current.locator,date:current.date,time:current.time,totalPrice:current.totalPrice}
        });
        notification = sent.success ? 'enviado' : 'no enviado';
      }
      if (confirmation) managerNotification = await notifyBookingManager(current,'Confirmada');
      return { success: true, notification, managerNotification };
    });
    if (result.error) return res.status(result.statusCode).json({ error: result.error });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/appointments/:id', requireStaff, async (req, res) => {
  try {
    await dbRun('DELETE FROM appointments WHERE id = ?', [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DISEOS
// ==================== INTEGRACION N8N / WHATSAPP ====================
// Rutas limitadas para que n8n consulte y ejecute acciones de negocio.

const customerPortalAttempts = new Map();
const customerPortalRateLimit = (req, res, next) => {
  const key = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const current = customerPortalAttempts.get(key);
  if (!current || now - current.startedAt > 15 * 60 * 1000) {
    customerPortalAttempts.set(key, { startedAt: now, count: 1 });
    return next();
  }
  if (current.count >= 12) return res.status(429).json({ error: 'Demasiados intentos. Espera unos minutos antes de volver a intentarlo.' });
  current.count += 1;
  next();
};
const normalizeCustomerPhone = value => String(value || '').replace(/\D/g, '');
app.get('/api/customer/appointments', customerPortalRateLimit, async (req, res) => {
  try {
    const locator = String(req.query.locator || '').trim().toUpperCase();
    const phone = normalizeCustomerPhone(req.query.phone);
    if (!locator || phone.length < 9) return res.status(400).json({ error: 'Introduce el localizador y el teléfono completo.' });
    const appointment = await dbGet('SELECT * FROM appointments WHERE UPPER(locator) = ?', [locator]);
    if (!appointment || normalizeCustomerPhone(appointment.clientPhone) !== phone) return res.status(404).json({ error: 'No encontramos una cita con esos datos.' });
    const requests = await dbAll('SELECT id, status, reason, createdAt, decidedAt, decisionNotes FROM cancellation_requests WHERE appointmentId = ? ORDER BY createdAt DESC', [appointment.id]);
    res.json([{ ...appointment, serviceIds: JSON.parse(appointment.serviceIds || '[]'), addonIds: JSON.parse(appointment.addonIds || '[]'), cancellationRequests: requests }]);
  } catch (err) { res.status(500).json({ error: 'No se pudieron consultar las citas.' }); }
});

app.post('/api/customer/appointments/:id/cancellation-requests', customerPortalRateLimit, async (req, res) => {
  try {
    const locator = String(req.body.locator || '').trim().toUpperCase();
    const phone = normalizeCustomerPhone(req.body.phone);
    const reason = String(req.body.reason || '').trim().slice(0, 500);
    if (!locator || phone.length < 9) return res.status(400).json({ error: 'Datos de verificación incompletos.' });
    const appointment = await dbGet('SELECT * FROM appointments WHERE id = ? AND UPPER(locator) = ?', [req.params.id, locator]);
    if (!appointment || normalizeCustomerPhone(appointment.clientPhone) !== phone) return res.status(404).json({ error: 'No encontramos esa cita.' });
    if (appointment.status !== 'Confirmada') return res.status(409).json({ error: 'Solo se pueden solicitar cancelaciones de citas confirmadas.' });
    const pending = await dbGet("SELECT id FROM cancellation_requests WHERE appointmentId = ? AND status = 'Pendiente'", [appointment.id]);
    if (pending) return res.status(409).json({ error: 'Ya existe una solicitud pendiente para esta cita.' });
    const id = 'cancel_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
    await dbRun('INSERT INTO cancellation_requests (id, appointmentId, locator, clientName, clientPhone, clientEmail, reason, status, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', [id, appointment.id, appointment.locator, appointment.clientName, appointment.clientPhone, appointment.clientEmail || '', reason, 'Pendiente', new Date().toISOString()]);
    res.json({ success: true, id, status: 'Pendiente' });
  } catch (err) { res.status(500).json({ error: 'No se pudo registrar la solicitud.' }); }
});

app.get('/api/cancellation-requests', requireStaff, async (req,res)=>{
 try { const rows=await dbAll('SELECT cr.*, a.date, a.time, a.status AS appointmentStatus FROM cancellation_requests cr LEFT JOIN appointments a ON a.id = cr.appointmentId ORDER BY CASE WHEN cr.status = "Pendiente" THEN 0 ELSE 1 END, cr.createdAt DESC'); res.json(rows); } catch(err){res.status(500).json({error:err.message});}
});

app.put('/api/cancellation-requests/:id/decision', requireStaff, async (req, res) => {
  try {
    const decision = String(req.body.decision || '');
    const decisionNotes = String(req.body.decisionNotes || '').trim().slice(0, 500);
    if (!['Aceptada', 'Rechazada'].includes(decision)) return res.status(400).json({ error: 'Decisión no válida.' });
    const request = await dbGet('SELECT * FROM cancellation_requests WHERE id = ?', [req.params.id]);
    if (!request) return res.status(404).json({ error: 'Solicitud no encontrada.' });
    if (request.status !== 'Pendiente') return res.status(409).json({ error: 'Esta solicitud ya ha sido resuelta.' });
    const appointment = await dbGet('SELECT * FROM appointments WHERE id = ?', [request.appointmentId]);
    if (!appointment) return res.status(404).json({ error: 'La cita asociada ya no existe.' });
    if (decision === 'Aceptada' && appointment.status !== 'Confirmada') return res.status(409).json({ error: 'La cita ya no está confirmada.' });
    const now = new Date().toISOString();
    await dbRun('UPDATE cancellation_requests SET status = ?, decidedAt = ?, decisionNotes = ? WHERE id = ?', [decision, now, decisionNotes, request.id]);
    if (decision === 'Aceptada') await dbRun("UPDATE appointments SET status = 'Cancelada', updatedAt = ?, lastActionSource = 'staff-cancellation-request', lastActionAt = ? WHERE id = ?", [now, now, appointment.id]);
    if (appointment.clientEmail) sendEmail({ to: appointment.clientEmail, subject: decision === 'Aceptada' ? 'Cancelación aceptada · cita ' + appointment.locator : 'Solicitud de cancelación rechazada · cita ' + appointment.locator, templateName: decision === 'Aceptada' ? 'booking-cancelled.html' : 'booking-confirmed.html', vars: { clientName: appointment.clientName, locator: appointment.locator, date: appointment.date, time: appointment.time, decisionNotes } });
    res.json({ success: true, decision, appointmentStatus: decision === 'Aceptada' ? 'Cancelada' : appointment.status });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

const n8nApiGuard = (req, res, next) => {
  const expected = String(process.env.N8N_API_KEY || '');
  if (!expected) return res.status(503).json({ error: 'N8N_API_KEY no configurada en el servidor' });
  const provided = String(req.get('X-API-Key') || '');
  const expectedBuffer = Buffer.from(expected, 'utf8');
  const providedBuffer = Buffer.from(provided, 'utf8');
  if (expectedBuffer.length !== providedBuffer.length || !crypto.timingSafeEqual(expectedBuffer, providedBuffer)) {
    return res.status(401).json({ error: 'API key de n8n no valida' });
  }
  next();
};
const normalizePhone = (value) => {
  let digits = String(value || '').replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.length === 9 && /^[6789]/.test(digits)) digits = '34' + digits;
  return digits;
};
const isValidPhone = (phone) => phone.length >= 9 && phone.length <= 15;
const requireN8nPhone = (req, res, next) => {
  const rawPhone = req.params.phone || (req.query && req.query.phone) || (req.body && req.body.phone) || '';
  const phone = normalizePhone(rawPhone);
  if (!isValidPhone(phone)) {
    return res.status(400).json({ error: 'Se requiere un teléfono válido para consultar o modificar una cita.' });
  }
  req.n8nPhone = phone;
  next();
};
const serializeAppointment = (a) => ({ ...a, serviceIds: JSON.parse(a.serviceIds || '[]'), addonIds: JSON.parse(a.addonIds || '[]') });

// La propiedad nunca es opcional: todas las consultas o cambios de una cita
// individual deben demostrar que el teléfono coincide con el de la reserva.
const n8nOwns = (appointment, req) => Boolean(req.n8nPhone) && normalizePhone(appointment.clientPhone) === req.n8nPhone;
const madridNow = () => {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date());
  const g = (t) => parts.find(p => p.type === t).value;
  return { date: g('year') + '-' + g('month') + '-' + g('day'), minutes: Number(g('hour')) * 60 + Number(g('minute')) };
};
const toMinutes = (hhmm) => {
  const value = String(hhmm || '');
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)) return null;
  return Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5));
};
const toHHMM = (min) => String(Math.floor(min / 60)).padStart(2, '0') + ':' + String(min % 60).padStart(2, '0');
const isPastAppointment = (a) => { const now = madridNow(); const start = toMinutes(a.time); if (a.date < now.date) return true; if (a.date > now.date) return false; return start !== null && start <= now.minutes; };


app.get('/api/integrations/n8n/health', n8nApiGuard, (req, res) => {
  res.json({ success: true, service: 'bettynails', version: 1, verifactu: 'not-active' });
});

app.get('/api/integrations/n8n/appointments/:id', n8nApiGuard, requireN8nPhone, async (req, res) => {
  try { const appointment = await dbGet('SELECT * FROM appointments WHERE id = ?', [req.params.id]); if (!appointment || !n8nOwns(appointment, req)) return res.status(404).json({ error: 'Cita no encontrada' }); res.json({ success: true, appointment: serializeAppointment(appointment) }); }
  catch (err) { res.status(500).json({ error: err.message }); }
});

app.get('/api/integrations/n8n/appointments/by-locator/:locator', n8nApiGuard, requireN8nPhone, async (req, res) => {
  try { const appointment = await dbGet('SELECT * FROM appointments WHERE locator = ?', [req.params.locator]); if (!appointment || !n8nOwns(appointment, req)) return res.status(404).json({ error: 'Cita no encontrada' }); res.json({ success: true, appointment: serializeAppointment(appointment) }); }
  catch (err) { res.status(500).json({ error: err.message }); }
});

app.get('/api/integrations/n8n/appointments/by-phone/:phone', n8nApiGuard, requireN8nPhone, async (req, res) => {
  try { const phone = req.n8nPhone; const status = req.query.status ? String(req.query.status) : null; const rows = await dbAll('SELECT * FROM appointments ORDER BY date ASC, time ASC'); const matches = rows.filter(a => normalizePhone(a.clientPhone) === phone && (!status || a.status === status)); res.json({ success: true, count: matches.length, appointments: matches.map(serializeAppointment) }); }
  catch (err) { res.status(500).json({ error: err.message }); }
});

const n8nSetStatus = async (req, res, targetStatus) => {
  try {
    const current = await dbGet('SELECT * FROM appointments WHERE id = ?', [req.params.id]);
    if (!current || !n8nOwns(current, req)) return res.status(404).json({ error: 'Cita no encontrada' });
    if (targetStatus === 'Completada' && current.status === 'Pendiente') return res.status(409).json({error:'Primero debe confirmar la gerente desde Staff'});
    if (targetStatus === 'Completada' && !isPastAppointment(current)) return res.status(409).json({ error: 'No se puede completar una cita futura' });
    if (targetStatus === 'Confirmada' && current.status === 'Completada') return res.status(409).json({ error: 'Una cita completada no puede volver a Confirmada' });
    if (targetStatus === 'Confirmada' && current.status === 'Cancelada') return res.status(409).json({ error: 'Una cita cancelada no puede reactivarse mediante esta accion' });
    if (targetStatus === 'Confirmada' && current.status === 'Cancelada') return res.status(409).json({ error: 'Una cita cancelada no puede reactivarse mediante esta accion' });
    if (targetStatus === 'Cancelada' && current.status === 'Completada') return res.status(409).json({ error: 'Una cita completada no puede cancelarse mediante esta accion' });
    if (targetStatus === 'Completada' && current.status === 'Cancelada') return res.status(409).json({ error: 'Una cita cancelada no puede completarse' });
    if (current.status === targetStatus) return res.json({ success: true, action: targetStatus, alreadySet: true, appointment: serializeAppointment(current) });
    const now = new Date().toISOString();
    const changed = await dbRun('UPDATE appointments SET status = ?, lastActionSource = ?, lastActionAt = ?, updatedAt = ? WHERE id = ? AND status IS ?', [targetStatus, 'n8n', now, now, req.params.id,current.status]);
    if (!changed.changes) return res.status(409).json({error:'La cita ha cambiado. Consulta de nuevo.'});
    const updated = await dbGet('SELECT * FROM appointments WHERE id = ?', [req.params.id]);
    if (targetStatus === 'Cancelada' && updated?.clientEmail) sendEmail({ to: updated.clientEmail, subject: 'Tu cita ' + updated.locator + ' ha sido cancelada - Bettynails', templateName: 'booking-cancelled.html', vars: { clientName: updated.clientName, locator: updated.locator, date: updated.date, time: updated.time } });
    res.json({ success: true, action: targetStatus, appointment: serializeAppointment(updated) });
  } catch (err) { res.status(500).json({ error: err.message }); }
};

app.post('/api/integrations/n8n/appointments/:id/confirm', n8nApiGuard, requireN8nPhone, (req, res) => res.status(403).json({error:'Solo la gerente puede confirmar una cita desde Staff'}));
app.post('/api/integrations/n8n/appointments/:id/cancel', n8nApiGuard, requireN8nPhone, (req, res) => n8nSetStatus(req, res, 'Cancelada'));
app.post('/api/integrations/n8n/appointments/:id/complete', n8nApiGuard, requireN8nPhone, (req, res) => n8nSetStatus(req, res, 'Completada'));

// ---- Catalogo, disponibilidad y reserva para el agente de WhatsApp ----
const readIntegerEnv = (name, fallback, minimum = 1, maximum = Number.MAX_SAFE_INTEGER) => {
  const parsed = Number.parseInt(process.env[name] || '', 10);
  return Number.isSafeInteger(parsed) && parsed >= minimum && parsed <= maximum ? parsed : fallback;
};
const SLOT_MINUTES = readIntegerEnv('SLOT_MINUTES', 30, 5, 240);
const MIN_LEAD_MINUTES = readIntegerEnv('N8N_MIN_LEAD_MINUTES', 60, 0);
const MAX_DAYS_AHEAD = readIntegerEnv('N8N_MAX_DAYS_AHEAD', 90, 1, 365);
const MAX_ACTIVE_PER_PHONE = readIntegerEnv('N8N_MAX_ACTIVE_APPOINTMENTS_PER_PHONE', 3, 1, 100);
const DAY_KEYS = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
const stripAccents = (v) => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const parseJson = (v, fallback) => { try { const x = typeof v === 'string' ? JSON.parse(v) : v; return x ?? fallback; } catch { return fallback; } };
const isDateStr = (value) => {
  const date = String(value || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = new Date(date + 'T00:00:00.000Z');
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
};

const requiresApproval = service => service.approvalRequired == null ? String(service.category || '') === 'diseno_personalizado' : Number(service.approvalRequired) === 1;

const loadServices = async (ids) => {
  const unique = [...new Set((ids || []).map(String))];
  if (!unique.length) return { error: 'Falta al menos un servicio' };
  const rows = await dbAll('SELECT * FROM services WHERE active = 1');
  const found = unique.map(id => rows.find(r => r.id === id));
  if (found.some(x => !x)) return { error: 'Algun servicio no existe o no esta activo' };
  const missingConfig = found.filter(x => !(Number(x.duration) > 0) || !(Number(x.price) > 0));
  if (missingConfig.length) return { error: 'Configura precio y duracion para estos servicios antes de aceptar reservas: ' + missingConfig.map(x => x.name).join(', ') };
  return { services: found, totalDuration: found.reduce((n, x) => n + Number(x.duration), 0), totalPrice: found.reduce((n, x) => n + Number(x.price), 0) };
};

const computeSlots = async ({ date, duration, specialistId, staff = false }) => {
  const cfg = await dbGet("SELECT workingHours, blockedSlots, vacations, calendarPublic FROM salón_config WHERE id = 'main'");
  const working = parseJson(cfg && cfg.workingHours, []);
  const blocked = parseJson(cfg && cfg.blockedSlots, []);
  const vacations = parseJson(cfg && cfg.vacations, []);
  if (!cfg || (!staff && Number(cfg.calendarPublic) !== 1)) return [];
  if (vacations.includes(date)) return [];
  const dayKey = DAY_KEYS[new Date(date + 'T12:00:00Z').getUTCDay()];
  const hours = working.find(h => stripAccents(h.day) === dayKey && h.enabled !== false);
  if (!hours) return [];
  const open = toMinutes(hours.open); const close = toMinutes(hours.close);
  if (open === null || close === null || close <= open || !Number.isFinite(duration) || duration <= 0) return [];
  const blockedIntervals = [];
  if (hours.breakStart || hours.breakEnd) {
    const start = toMinutes(hours.breakStart), end = toMinutes(hours.breakEnd);
    if (start === null || end === null || !(open < start && start < end && end < close)) return [];
    blockedIntervals.push([start, end]);
  }
  for (const b of blocked) {
    const txt = String(b).trim();
    if (txt === date) return [];
    const m = /^(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2})\s*-\s*(\d{2}:\d{2})$/.exec(txt);
    if (m && m[1] === date) {
      const start = toMinutes(m[2]); const end = toMinutes(m[3]);
      if (start !== null && end !== null && end > start) blockedIntervals.push([start, end]);
    }
  }

  // Si el salón solo tiene el especialista genérico "any", se trata como
  // un único recurso real (cabina). Si hay personal concreto, "any" no cuenta
  // como especialista asignable.
  const activeSpecialists = await dbAll('SELECT id, name FROM specialists WHERE active = 1');
  const namedSpecialists = activeSpecialists.filter(s => s.id !== 'any');
  const assignableSpecialists = namedSpecialists.length
    ? namedSpecialists
    : activeSpecialists.filter(s => s.id === 'any').slice(0, 1);
  const specialists = specialistId
    ? assignableSpecialists.filter(s => s.id === specialistId)
    : assignableSpecialists;
  if (!specialists.length) return [];

  const booked = (await dbAll("SELECT specialistId, time, totalDuration FROM appointments WHERE date = ? AND status != 'Cancelada'", [date]))
    .map(a => ({ specialistId: String(a.specialistId || ''), start: toMinutes(a.time), end: toMinutes(a.time) + (Number(a.totalDuration) || SLOT_MINUTES) }))
    .filter(a => a.start !== null);
  const now = madridNow();
  const overlaps = (s1, e1, s2, e2) => s1 < e2 && s2 < e1;
  const slots = [];

  for (let t = open; t + duration <= close; t += staff ? 1 : SLOT_MINUTES) {
    if (date === now.date && t < now.minutes + (staff ? 1 : MIN_LEAD_MINUTES)) continue;
    if (blockedIntervals.some(([bs, be]) => overlaps(t, t + duration, bs, be))) continue;

    const clash = booked.filter(a => overlaps(t, t + duration, a.start, a.end));
    const taken = new Set(clash
      .filter(a => assignableSpecialists.some(sp => sp.id === a.specialistId))
      .map(a => a.specialistId));

    if (specialistId) {
      const hasUnassignedConflict = clash.some(a => !assignableSpecialists.some(sp => sp.id === a.specialistId));
      if (!taken.has(specialistId) && !hasUnassignedConflict) {
        slots.push({ time: toHHMM(t), specialistIds: [specialistId] });
      }
      continue;
    }

    const free = assignableSpecialists.filter(sp => !taken.has(sp.id));
    const unassignedConflicts = clash.filter(a => !assignableSpecialists.some(sp => sp.id === a.specialistId)).length;
    const available = free.slice(unassignedConflicts);
    if (available.length) slots.push({ time: toHHMM(t), specialistIds: available.map(s => s.id) });
  }
  return slots;
};

app.get('/api/integrations/n8n/catalog', n8nApiGuard, async (req, res) => {
  try {
    const services = (await dbAll('SELECT * FROM services WHERE active = 1 ORDER BY sortOrder ASC, name ASC')).map(s => ({ id: s.id, name: s.name, category: s.category || '', description: s.description || s.shortDescription || '', shortDescription: s.shortDescription || s.description || '', duration: s.duration == null ? null : Number(s.duration), durationMinutes: s.duration == null ? 0 : Number(s.duration), price: s.price == null ? null : Number(s.price), approvalRequired: s.approvalRequired, requiresApproval: requiresApproval(s) }));
    const specialists = (await dbAll('SELECT id, name, role FROM specialists WHERE active = 1')).filter(s => s.id !== 'any').map(s => ({ id: s.id, name: s.name, role: s.role || '' }));
    const cfg = await dbGet("SELECT name, phone, whatsapp, address, hours, workingHours FROM salón_config WHERE id = 'main'");
    res.json({ success: true, salon: cfg ? { name: cfg.name, phone: cfg.phone, whatsapp: cfg.whatsapp, address: cfg.address, hours: cfg.hours, workingHours: parseJson(cfg.workingHours, []) } : null, currency: 'EUR', services, specialists });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

const publicTimes = async (date, serviceId) => {
  const today = madridNow().date;
  if (!isDateStr(date) || date < today || Date.parse(date) - Date.parse(today) > MAX_DAYS_AHEAD * 86400000) {
    return {error: 'Selecciona una fecha válida dentro de los próximos ' + MAX_DAYS_AHEAD + ' días.'};
  }
  const svc = await loadServices([serviceId]);
  if (svc.error) return {error: 'Servicio no disponible para reserva web. Contacta con el salón.'};
  const slots = await computeSlots({date, duration: svc.totalDuration});
  return {times: slots.map(slot => slot.time), name: svc.services[0].name, requiresApproval: svc.services.some(requiresApproval)};
};

app.get('/api/public/availability', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  try {
    const data = await publicTimes(req.query.date, req.query.serviceId);
    if (data.error) return res.status(400).json(data);
    res.json({success: true, times: data.times, requiresApproval: data.requiresApproval});
  } catch {
    res.status(500).json({error: 'No se ha podido consultar la agenda.'});
  }
});

app.get('/api/integrations/n8n/availability', n8nApiGuard, async (req, res) => {
  try {
    const date = String(req.query.date || '');
    if (!isDateStr(date)) return res.status(400).json({ error: 'date debe tener formato YYYY-MM-DD' });
    const now = madridNow();
    if (date < now.date) return res.status(400).json({ error: 'La fecha ya ha pasado' });
    if ((Date.parse(date + 'T12:00:00Z') - Date.parse(now.date + 'T12:00:00Z')) / 86400000 > MAX_DAYS_AHEAD) return res.status(400).json({ error: 'Solo se puede reservar con ' + MAX_DAYS_AHEAD + ' dias de antelacion como maximo' });
    const ids = String(req.query.serviceIds || '').split(',').map(x => x.trim()).filter(Boolean);
    const svc = await loadServices(ids);
    if (svc.error) return res.status(400).json({ error: svc.error });
    const slots = await computeSlots({ date, duration: svc.totalDuration, specialistId: req.query.specialistId ? String(req.query.specialistId) : null });
    res.json({ success: true, date, totalDurationMinutes: svc.totalDuration, totalPrice: svc.totalPrice, count: slots.length, slots });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

let n8nBookingQueue = Promise.resolve();
const withBookingLock = (fn) => { const run = n8nBookingQueue.then(fn, fn); n8nBookingQueue = run.catch(() => {}); return run; };

const notifyBookingManager = async (appt, status) => {
  const field = status === 'Confirmada' ? 'noticeConfirmed' : 'noticePending';
  const existing = await dbGet('SELECT ' + field + ' AS notice FROM appointments WHERE id=?', [appt.id]);
  if (existing?.notice) return existing.notice;
  let cfg = {};
  try { cfg = JSON.parse(fs.readFileSync(path.join(path.dirname(dbPath), 'booking-notifications.json'), 'utf8')); } catch {}
  const url = process.env.BJ_BOOKING_WEBHOOK_URL || cfg.url;
  let key = '';
  try { key = process.env.BJ_BOOKING_WEBHOOK_KEY_FILE ? fs.readFileSync(process.env.BJ_BOOKING_WEBHOOK_KEY_FILE,'utf8').trim() : String(cfg.key || '').trim(); } catch {}
  let result = 'Sin configurar';
  if (url && key) {
    const claim = await dbRun('UPDATE appointments SET ' + field + '=? WHERE id=? AND ' + field + ' IS NULL', ['Enviando', appt.id]);
    if (!claim.changes) return (await dbGet('SELECT ' + field + ' AS notice FROM appointments WHERE id=?',[appt.id]))?.notice;
    try {
      const text = (status === 'Confirmada' ? 'Cita confirmada' : 'Solicitud pendiente de aprobación') + ' · Bettynails\n' + 'Localizador: ' + appt.locator + '\nFecha y hora: ' + appt.date + ' · ' + appt.time + '\nCliente: ' + appt.clientName + '\nConsulta los detalles en Staff.';
      const r = await fetch(url,{method:'POST',headers:{'Content-Type':'application/json','X-BJ-Booking-Key':key},body:JSON.stringify({text}),signal:AbortSignal.timeout(10000),redirect:'error'});
      const body = await r.json().catch(()=>({}));
      result = r.ok && (body.key?.id || body.id || body.message?.key?.id) ? 'Aceptado por WhatsApp' : 'Envio sin confirmar';
    } catch { result = 'Envio sin confirmar'; }
  }
  await dbRun('UPDATE appointments SET ' + field + '=? WHERE id=?',[result,appt.id]);
  return result;
};

const createBooking = async (b, source) => withBookingLock(async () => {
      const clientName = String(b.clientName || '').trim().slice(0, 120);
      const phone = normalizePhone(b.clientPhone);
      const clientEmail = String(b.clientEmail || '').trim().slice(0, 254);
      const date = String(b.date || ''); const time = String(b.time || '');
      if (!clientName) return { status: 400, body: { error: 'Falta el nombre de la clienta' } };
      if (source === 'web' && b.privacyAccepted !== true) return {status:400,body:{error:'Es necesario aceptar la política de privacidad.'}};
      if (phone.length < 9 || phone.length > 15) return { status: 400, body: { error: 'Telefono no valido' } };
      if (!isDateStr(date) || toMinutes(time) === null) return { status: 400, body: { error: 'Fecha u hora no validas' } };
      const svc = await loadServices(Array.isArray(b.serviceIds) ? b.serviceIds : []);
      if (svc.error) return { status: 400, body: { error: svc.error } };
      if (source === 'web' && (svc.services.length !== 1 || svc.services[0].name !== b.serviceType)) return {status:409,body:{error:'El servicio ha cambiado. Vuelve a elegirlo.'}};
      const now = madridNow();
      if (date < now.date) return { status: 400, body: { error: 'La fecha ya ha pasado' } };
      if ((Date.parse(date + 'T12:00:00Z') - Date.parse(now.date + 'T12:00:00Z')) / 86400000 > MAX_DAYS_AHEAD) return { status: 400, body: { error: 'Fecha demasiado lejana' } };
      const all = await dbAll("SELECT * FROM appointments WHERE status IN ('Confirmada','Pendiente')");
      const mine = all.filter(a => normalizePhone(a.clientPhone) === phone);
      const requestedServiceIds = svc.services.map(service => service.id).sort();
      const same = mine.find(a => {
        if (a.date !== date || a.time !== toHHMM(toMinutes(time))) return false;
        const existingServiceIds = parseJson(a.serviceIds, []).map(String).sort();
        return existingServiceIds.length === requestedServiceIds.length &&
          existingServiceIds.every((id, index) => id === requestedServiceIds[index]);
      });
      if (same) return { status: 200, body: { success: true, alreadyExists: true, appointment: serializeAppointment(same) } };
      if (mine.filter(a => a.date >= now.date).length >= MAX_ACTIVE_PER_PHONE) return { status: 429, body: { error: 'Esta clienta ya tiene el maximo de citas activas', code: 'TOO_MANY_ACTIVE_APPOINTMENTS' } };
      const requestedSpecialistId = b.specialistId ? String(b.specialistId).trim() : null;
      const slots = await computeSlots({ date, duration: svc.totalDuration, specialistId: requestedSpecialistId });
      const slot = slots.find(s => s.time === toHHMM(toMinutes(time)));
      if (!slot) return { status: 409, body: { error: 'Ese hueco ya no esta disponible', code: 'SLOT_UNAVAILABLE', alternatives: slots.slice(0, 6).map(s => s.time) } };
      const specialistId = requestedSpecialistId || slot.specialistIds[0];
      if (!specialistId || !slot.specialistIds.includes(specialistId)) {
        return { status: 409, body: { error: 'No hay un especialista disponible para ese horario', code: 'SPECIALIST_UNAVAILABLE' } };
      }
      let locator = ''; for (let i = 0; i < 20; i++) { const c = 'LGN-' + Math.floor(1000 + Math.random() * 9000); if (!(await dbGet('SELECT id FROM appointments WHERE locator = ?', [c]))) { locator = c; break; } }
      if (!locator) return { status: 500, body: { error: 'No se pudo generar el localizador' } };
      const id = 'appt_' + Date.now() + '_' + crypto.randomBytes(3).toString('hex');
      const ts = new Date().toISOString();
      const notes = String(b.notes || '').trim().slice(0, source === 'web' ? 1000 : 500);
      const status = svc.services.some(requiresApproval) ? 'Pendiente' : 'Confirmada';
      await dbRun('INSERT INTO appointments (id, locator, serviceIds, addonIds, specialistId, date, time, totalPrice, totalDuration, clientName, clientPhone, clientEmail, status, notes, createdAt, updatedAt, lastActionSource, lastActionAt, privacyAcceptedAt, privacyPolicyVersion) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
        [id, locator, JSON.stringify(svc.services.map(x => x.id)), '[]', specialistId, date, toHHMM(toMinutes(time)), svc.totalPrice, svc.totalDuration, clientName, phone, clientEmail, status, notes, ts, ts, source, ts, source === 'web' ? ts : null, source === 'web' ? String(b.privacyPolicyVersion || '2026-11-27').slice(0,40) : null]);
      const created = await dbGet('SELECT * FROM appointments WHERE id = ?', [id]);
      const managerNotification = await notifyBookingManager(created,status);
      if (status === 'Confirmada' && clientEmail) sendEmail({ to: clientEmail, subject: 'Tu cita esta confirmada - PIN ' + locator + ' - Bettynails', templateName: 'booking-confirmed.html', vars: { clientName, locator, date, time: created.time, totalPrice: svc.totalPrice } });
      return { status: 201, body: { success: true, appointment: serializeAppointment(created), managerNotification } };
});
app.post('/api/integrations/n8n/appointments', n8nApiGuard, async (req, res) => {
  try {
    const out = await createBooking(req.body || {}, 'n8n');
    res.status(out.status).json(out.body);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.get('/api/designs', requireStaff, async (req, res) => {
  try {
    const designs = await dbAll('SELECT * FROM custom_designs ORDER BY createdAt DESC');
    res.json(designs);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/designs', async (req, res) => {
  try {
    const { id, code, clientName, clientPhone, clientEmail, shape, notes, imageBase64 } = req.body;

    await dbRun(
      `INSERT INTO custom_designs
       (id, code, clientName, clientPhone, clientEmail, shape, notes, imageBase64, status, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, code, clientName, clientPhone, clientEmail, shape, notes, imageBase64, 'Pendiente', new Date().toISOString(), new Date().toISOString()]
    );

    res.json({ success: true, id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/designs/:id', requireStaff, async (req, res) => {
  try {
    const { status } = req.body;

    await dbRun(
      'UPDATE custom_designs SET status = ?, updatedAt = ? WHERE id = ?',
      [status, new Date().toISOString(), req.params.id]
    );

    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/designs/:id', requireStaff, async (req, res) => {
  try {
    await dbRun('DELETE FROM custom_designs WHERE id = ?', [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// CONFIGURACIN
// Solo se exponen los campos necesarios para la web pública y sus textos legales.
const PUBLIC_CONFIG_FIELDS = [
  'name', 'description', 'phone', 'email', 'address', 'hours', 'logo', 'coverPhoto',
  'primaryColor', 'accentColor', 'backgroundColor', 'whatsapp',
  'legalTitular', 'legalNif', 'legalAddress', 'legalEmail', 'legalPhone', 'legalRegistry',
  'legalCustomNotice', 'privacyCustomText', 'cookiesCustomText'
];

app.get('/api/config', async (req, res) => {
  try {
    const config = await dbGet('SELECT * FROM salón_config WHERE id = ?', ['main']);
    if (!config) return res.json({});
    const publicConfig = Object.fromEntries(
      PUBLIC_CONFIG_FIELDS.filter((field) => config[field] !== undefined).map((field) => [field, config[field]])
    );
    res.set('Cache-Control', 'no-cache');
    res.json(publicConfig);
  } catch (err) {
    console.error('Error leyendo configuración pública:', err);
    res.status(500).json({ error: 'No se pudo cargar la configuración.' });
  }
});

// La configuración operativa completa solo está disponible para una sesión Staff válida.
app.get('/api/staff/config', requireStaff, async (req, res) => {
  try {
    const config = await dbGet('SELECT * FROM salón_config WHERE id = ?', ['main']);
    res.set('Cache-Control', 'no-store');
    const autopilot = process.env.AUTOPILOT_STAFF_URL?.trim() || '';
    const autopilotUrl = /^https:\/\/[^\s]+$/i.test(autopilot) && URL.canParse(autopilot) ? autopilot : '';
    res.json({ ...config, autopilotUrl });
  } catch (err) {
    console.error('Error leyendo configuración Staff:', err);
    res.status(500).json({ error: 'No se pudo cargar la configuración.' });
  }
});

app.put('/api/config', requireStaff, async (req, res) => {
  try {
    const { name, description, phone, email, address, hours, logo, coverPhoto, primaryColor, accentColor, backgroundColor, whatsapp, calendarPublic, workingHours, blockedSlots, vacations, nailShapes, nailLengths, nailStyles, products, dashboardModules, legalTitular, legalNif, legalAddress, legalEmail, legalPhone, legalRegistry, legalCustomNotice, privacyCustomText, cookiesCustomText } = req.body;
    if ([name, description, phone, whatsapp, legalPhone, legalCustomNotice, privacyCustomText, cookiesCustomText].some(value => refreshPublicText(value) !== value)) {
      return res.status(400).json({ error: 'Revisa los datos del salón. Retira la marca o el número anterior antes de guardar.' });
    }
    if (!Array.isArray(workingHours) || workingHours.some(h => {
      if (h.enabled === false) return false;
      const times = h.breakStart || h.breakEnd ? [h.open,h.breakStart,h.breakEnd,h.close] : [h.open,h.close];
      return times.some((t,i) => toMinutes(t) === null || (i > 0 && t <= times[i-1]));
    })) return res.status(400).json({error:'Comprueba apertura, inicio y fin de pausa y cierre, en ese orden.'});
    const existing = await dbGet('SELECT id FROM salón_config WHERE id = ?', ['main']);
    const values = [name, description, phone, email, address, hours, logo, coverPhoto, primaryColor, accentColor, backgroundColor, whatsapp, calendarPublic === undefined ? 1 : (calendarPublic ? 1 : 0), JSON.stringify(workingHours ?? []), JSON.stringify(blockedSlots ?? []), JSON.stringify(vacations ?? []), JSON.stringify(nailShapes ?? []), JSON.stringify(nailLengths ?? []), JSON.stringify(nailStyles ?? []), JSON.stringify(products ?? []), JSON.stringify(Array.isArray(dashboardModules) ? dashboardModules : []), legalTitular ?? '', legalNif ?? '', legalAddress ?? '', legalEmail ?? '', legalPhone ?? '', legalRegistry ?? '', legalCustomNotice ?? '', privacyCustomText ?? '', cookiesCustomText ?? '', new Date().toISOString()];
    if (existing) {
      await dbRun('UPDATE salón_config SET name=?, description=?, phone=?, email=?, address=?, hours=?, logo=?, coverPhoto=?, primaryColor=?, accentColor=?, backgroundColor=?, whatsapp=?, calendarPublic=?, workingHours=?, blockedSlots=?, vacations=?, nailShapes=?, nailLengths=?, nailStyles=?, products=?, dashboardModules=?, legalTitular=?, legalNif=?, legalAddress=?, legalEmail=?, legalPhone=?, legalRegistry=?, legalCustomNotice=?, privacyCustomText=?, cookiesCustomText=?, updatedAt=? WHERE id=?', [...values, 'main']);
    } else {
      await dbRun(`INSERT INTO salón_config (id,name,description,phone,email,address,hours,logo,coverPhoto,primaryColor,accentColor,backgroundColor,whatsapp,calendarPublic,workingHours,blockedSlots,vacations,nailShapes,nailLengths,nailStyles,products,dashboardModules,legalTitular,legalNif,legalAddress,legalEmail,legalPhone,legalRegistry,legalCustomNotice,privacyCustomText,cookiesCustomText,updatedAt) VALUES (${['main', ...values].map(() => '?').join(',')})`, ['main', ...values]);
    }
    res.json({ success: true });
  } catch (err) { console.error('Error guardando configuración:', err); res.status(500).json({ error: err.message }); }
});

// SERVICIOS
app.get('/api/services', async (req, res) => {
  try {
    const services = await dbAll('SELECT * FROM services WHERE active = 1 ORDER BY sortOrder ASC, name ASC');
    res.json(services);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/services', requireStaff, async (req, res) => {
  try {
    const { id, name, duration, price, description, shortDescription, longDescription, category, icon, featured, sortOrder, instagramSource, approvalRequired } = req.body;
    if (approvalRequired !== undefined && approvalRequired !== null && ![true, false, 0, 1].includes(approvalRequired)) return res.status(400).json({error: 'Confirmación del servicio no válida.'});
    const now = new Date().toISOString();
    await dbRun(
      'INSERT INTO services (id, name, duration, price, description, shortDescription, longDescription, category, icon, featured, sortOrder, instagramSource, updatedAt, approvalRequired, active) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)',
      [id, name, duration ?? null, price ?? null, description || shortDescription || '', shortDescription || description || '', longDescription || '', category || 'diseno_personalizado', icon || '', featured ? 1 : 0, Number(sortOrder) || 0, instagramSource || '', now, approvalRequired == null ? null : Number(approvalRequired)]
    );

    res.json({ success: true, id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Una sustitución rápida de la foto no debe sobrescribir el precio, los horarios
// ni otros cambios que se hayan guardado desde otra sesión de Staff.
app.patch('/api/services/:id/photo', requireStaff, async (req, res) => {
  const photo = req.body?.photo;
  if (!validTreatmentPhoto(photo)) return res.status(400).json({ error: 'Elige una foto disponible o sube una imagen válida.' });
  try {
    const result = await dbRun('UPDATE services SET icon = ?, updatedAt = ? WHERE id = ? AND active = 1',
      [photo, new Date().toISOString(), req.params.id]);
    if (!result.changes) return res.status(404).json({ error: 'Este servicio ya no está disponible.' });
    res.json({ success: true });
  } catch {
    res.status(500).json({ error: 'No se pudo actualizar la foto.' });
  }
});

app.put('/api/services/:id', requireStaff, async (req, res) => {
  try {
    const { name, duration, price, description, shortDescription, longDescription, category, icon, featured, sortOrder, instagramSource, approvalRequired } = req.body;
    if (approvalRequired !== undefined && approvalRequired !== null && ![true, false, 0, 1].includes(approvalRequired)) return res.status(400).json({error: 'Confirmación del servicio no válida.'});
    await dbRun(
      'UPDATE services SET name = ?, duration = ?, price = ?, description = ?, shortDescription = ?, longDescription = ?, category = ?, icon = ?, featured = ?, sortOrder = ?, instagramSource = ?, updatedAt = ?, approvalRequired = CASE WHEN ? THEN ? ELSE approvalRequired END WHERE id = ?',
      [name, duration ?? null, price ?? null, description || shortDescription || '', shortDescription || description || '', longDescription || '', category || 'diseno_personalizado', icon || '', featured ? 1 : 0, Number(sortOrder) || 0, instagramSource || '', new Date().toISOString(), approvalRequired !== undefined ? 1 : 0, approvalRequired == null ? null : Number(approvalRequired), req.params.id]
    );

    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/services/:id', requireStaff, async (req, res) => {
  try {
    await dbRun('UPDATE services SET active = 0 WHERE id = ?', [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ESPECIALISTAS
app.get('/api/specialists', async (req, res) => {
  try {
    const specialists = await dbAll('SELECT * FROM specialists WHERE active = 1');
    res.json(specialists);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/specialists', requireStaff, async (req, res) => {
  try {
    const { id, name, role, photo, description } = req.body;

    await dbRun(
      'INSERT INTO specialists (id, name, role, photo, description, active) VALUES (?, ?, ?, ?, ?, 1)',
      [id, name, role, photo, description || '']
    );

    res.json({ success: true, id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/specialists/:id', requireStaff, async (req, res) => {
  try {
    if (req.params.id === 'any') return res.status(400).json({ error: 'El especialista automático es un registro del sistema y no se puede modificar.' });
    const { name, role, photo, description } = req.body;

    await dbRun(
      'UPDATE specialists SET name = ?, role = ?, photo = ?, description = ? WHERE id = ?',
      [name, role, photo, description || '', req.params.id]
    );

    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/specialists/:id', requireStaff, async (req, res) => {
  try {
    if (req.params.id === 'any') return res.status(400).json({ error: 'El especialista automático no se puede desactivar: es necesario para la asignación de citas.' });
    await dbRun('UPDATE specialists SET active = 0 WHERE id = ?', [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==================== OFERTAS, BONOS REGALO Y CAMPAÑAS ====================
const cleanText = (value, max = 500) => String(value ?? '').trim().slice(0, max);
const madridToday = () => madridNow().date;
const madridDateTime = () => { const now = madridNow(); return `${now.date} ${String(Math.floor(now.minutes / 60)).padStart(2, '0')}:${String(now.minutes % 60).padStart(2, '0')}:59`; };

app.get('/api/public/offers', async (req, res) => {
  try {
    const today = madridToday();
    const offers = await dbAll("SELECT id, title, description, badge, discountType, discountValue, startDate, endDate FROM offers WHERE active = 1 AND showOnHome = 1 AND (startDate IS NULL OR startDate = '' OR startDate <= ?) AND (endDate IS NULL OR endDate = '' OR endDate >= ?) ORDER BY updatedAt DESC", [today, today]);
    res.set('Cache-Control', 'public, max-age=60');
    res.json(offers);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.get('/api/staff/offers', requireStaff, async (req, res) => {
  try { res.json(await dbAll('SELECT * FROM offers ORDER BY updatedAt DESC')); }
  catch (err) { res.status(500).json({ error: err.message }); }
});
app.post('/api/staff/offers', requireStaff, async (req, res) => {
  try {
    const { id, title, description, badge, discountType, discountValue, startDate, endDate, active, showOnHome } = req.body || {};
    if (!cleanText(title, 120)) return res.status(400).json({ error: 'El título de la oferta es obligatorio.' });
    if (startDate && endDate && endDate < startDate) return res.status(400).json({ error: 'La fecha final no puede ser anterior a la inicial.' });
    const now = new Date().toISOString(); const offerId = cleanText(id, 80) || `offer_${Date.now()}`;
    await dbRun('INSERT INTO offers (id,title,description,badge,discountType,discountValue,startDate,endDate,active,showOnHome,createdAt,updatedAt) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)', [offerId,cleanText(title,120),cleanText(description,500),cleanText(badge,40),cleanText(discountType,20) || 'text',cleanText(discountValue,40),cleanText(startDate,10),cleanText(endDate,10),active ? 1 : 0,showOnHome ? 1 : 0,now,now]);
    res.json({ success: true, id: offerId });
  } catch (err) { res.status(500).json({ error: err.message }); }
});
app.put('/api/staff/offers/:id', requireStaff, async (req, res) => {
  try {
    const current = await dbGet('SELECT * FROM offers WHERE id = ?', [req.params.id]);
    if (!current) return res.status(404).json({ error: 'Oferta no encontrada.' });
    const v = req.body || {}; const title = cleanText(v.title ?? current.title,120);
    const startDate = cleanText(v.startDate ?? current.startDate,10); const endDate = cleanText(v.endDate ?? current.endDate,10);
    if (!title) return res.status(400).json({ error: 'El título de la oferta es obligatorio.' });
    if (startDate && endDate && endDate < startDate) return res.status(400).json({ error: 'La fecha final no puede ser anterior a la inicial.' });
    await dbRun('UPDATE offers SET title=?,description=?,badge=?,discountType=?,discountValue=?,startDate=?,endDate=?,active=?,showOnHome=?,updatedAt=? WHERE id=?', [title,cleanText(v.description ?? current.description,500),cleanText(v.badge ?? current.badge,40),cleanText(v.discountType ?? current.discountType,20),cleanText(v.discountValue ?? current.discountValue,40),startDate,endDate,(v.active ?? current.active) ? 1 : 0,(v.showOnHome ?? current.showOnHome) ? 1 : 0,new Date().toISOString(),req.params.id]);
    res.json({ success: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});
app.delete('/api/staff/offers/:id', requireStaff, async (req, res) => {
  try { await dbRun('DELETE FROM offers WHERE id = ?', [req.params.id]); res.json({ success: true }); }
  catch (err) { res.status(500).json({ error: err.message }); }
});

const newVoucherCode = () => `BN-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
let voucherRedemptionQueue = Promise.resolve();
const withVoucherRedemptionLock = (fn) => { const run = voucherRedemptionQueue.then(fn, fn); voucherRedemptionQueue = run.catch(() => {}); return run; };
app.get('/api/staff/vouchers', requireStaff, async (req, res) => {
  try { res.json(await dbAll("SELECT *, CASE WHEN status = 'Activo' AND expiresAt IS NOT NULL AND expiresAt != '' AND expiresAt < ? THEN 'Caducado' ELSE status END AS displayStatus FROM gift_vouchers ORDER BY createdAt DESC", [madridToday()])); }
  catch (err) { res.status(500).json({ error: err.message }); }
});
app.post('/api/staff/vouchers', requireStaff, async (req, res) => {
  try {
    const v = req.body || {}; const amount = Math.round(Number(v.amount) * 100) / 100;
    if (!Number.isFinite(amount) || amount <= 0 || amount > 5000) return res.status(400).json({ error: 'El importe debe estar entre 0,01 € y 5.000 €.' });
    const expiresAt = cleanText(v.expiresAt, 10);
    if (expiresAt && expiresAt < madridToday()) return res.status(400).json({ error: 'La caducidad no puede estar en el pasado.' });
    const now = new Date().toISOString(); const id = `voucher_${Date.now()}`; let code = newVoucherCode();
    while (await dbGet('SELECT id FROM gift_vouchers WHERE code = ?', [code])) code = newVoucherCode();
    await dbRun('INSERT INTO gift_vouchers (id,code,purchaserName,recipientName,recipientEmail,message,initialAmount,balance,status,expiresAt,createdAt,updatedAt) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)', [id,code,cleanText(v.purchaserName,120),cleanText(v.recipientName,120),cleanText(v.recipientEmail,160),cleanText(v.message,300),amount,amount,'Activo',expiresAt,now,now]);
    await dbRun('INSERT INTO gift_voucher_transactions (id,voucherId,amount,type,note,createdAt) VALUES (?,?,?,?,?,?)', [`vtx_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,id,amount,'Emisión','Emisión del bono regalo',now]);
    res.json({ success: true, id, code });
  } catch (err) { res.status(500).json({ error: err.message }); }
});
app.post('/api/staff/vouchers/:id/send-email', requireStaff, async (req, res) => {
  try {
    const v=await dbGet('SELECT * FROM gift_vouchers WHERE id = ?', [req.params.id]);
    if(!v)return res.status(404).json({error:'Bono no encontrado.'});
    if(!v.recipientEmail)return res.status(400).json({error:'El bono no tiene email de destinatario.'});
    const result=await sendEmail({to:v.recipientEmail,subject:'Tu bono regalo de Bettynails ✨',templateName:'gift-voucher.html',vars:{recipientName:v.recipientName||'Una persona especial',amount:Number(v.initialAmount).toFixed(2).replace('.',','),balance:Number(v.balance).toFixed(2).replace('.',','),code:v.code,message:v.message||'Disfruta de un momento solo para ti.',expiresAt:v.expiresAt?'Válido hasta: '+v.expiresAt:'Sin fecha de caducidad indicada'}});
    if(!result.success)return res.status(502).json({error:result.error||'No se pudo enviar el correo.'});
    res.json({success:true,dev:Boolean(result.dev),email:v.recipientEmail});
  }catch(err){res.status(500).json({error:err.message});}
});
app.post('/api/staff/vouchers/:id/redeem', requireStaff, async (req, res) => {
  try {
    const result = await withVoucherRedemptionLock(async () => {
      const amount = Math.round(Number(req.body?.amount) * 100) / 100;
      const note = cleanText(req.body?.note,240);
      if (!Number.isFinite(amount) || amount <= 0) return { status: 400, body: { error: 'Indica un importe de canje válido.' } };
      await dbRun('BEGIN IMMEDIATE');
      try {
        const voucher = await dbGet('SELECT * FROM gift_vouchers WHERE id = ?', [req.params.id]);
        if (!voucher || voucher.status !== 'Activo') { await dbRun('ROLLBACK'); return { status: 404, body: { error: 'Bono no encontrado o no activo.' } }; }
        if (voucher.expiresAt && voucher.expiresAt < madridToday()) { await dbRun('ROLLBACK'); return { status: 400, body: { error: 'El bono está caducado.' } }; }
        if (amount > Number(voucher.balance) + 0.00001) { await dbRun('ROLLBACK'); return { status: 400, body: { error: 'El importe supera el saldo disponible.' } }; }
        const balance = Math.round((Number(voucher.balance) - amount) * 100) / 100; const now = new Date().toISOString();
        await dbRun('UPDATE gift_vouchers SET balance=?,status=?,updatedAt=? WHERE id=?', [balance,balance <= 0.00001 ? 'Agotado' : 'Activo',now,voucher.id]);
        await dbRun('INSERT INTO gift_voucher_transactions (id,voucherId,amount,type,note,createdAt) VALUES (?,?,?,?,?,?)', [`vtx_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,voucher.id,-amount,'Canje',note,now]);
        await dbRun('COMMIT');
        return { status: 200, body: { success: true, balance, status: balance <= 0.00001 ? 'Agotado' : 'Activo' } };
      } catch (err) { try { await dbRun('ROLLBACK'); } catch {} throw err; }
    });
    res.status(result.status).json(result.body);
  } catch (err) { res.status(500).json({ error: err.message }); }
});
app.get('/api/staff/vouchers/:id/transactions', requireStaff, async (req, res) => {
  try { res.json(await dbAll('SELECT * FROM gift_voucher_transactions WHERE voucherId = ? ORDER BY createdAt DESC', [req.params.id])); }
  catch (err) { res.status(500).json({ error: err.message }); }
});

app.get('/api/staff/campaigns', requireStaff, async (req, res) => {
  try { res.json(await dbAll('SELECT * FROM marketing_campaigns ORDER BY updatedAt DESC')); }
  catch (err) { res.status(500).json({ error: err.message }); }
});
app.post('/api/staff/campaigns', requireStaff, async (req, res) => {
  try {
    const c = req.body || {}; if (!cleanText(c.title,120) || !cleanText(c.caption,2000)) return res.status(400).json({ error: 'Título y texto de campaña son obligatorios.' });
    const now = new Date().toISOString(); const id = `campaign_${Date.now()}`;
    const status = ['Borrador','Aprobada','Programada','Archivada'].includes(c.status) ? c.status : 'Borrador';
    const instagramEnabled = c.instagramEnabled && c.consentConfirmed && c.galleryId && String(c.channel || 'Instagram').toLowerCase().includes('instagram') ? 1 : 0;
    await dbRun('INSERT INTO marketing_campaigns (id,title,caption,channel,status,scheduledAt,galleryId,instagramEnabled,consentConfirmed,createdAt,updatedAt) VALUES (?,?,?,?,?,?,?,?,?,?,?)', [id,cleanText(c.title,120),cleanText(c.caption,2000),cleanText(c.channel,40) || 'Instagram',status,cleanText(c.scheduledAt,30),cleanText(c.galleryId,100),instagramEnabled,c.consentConfirmed ? 1 : 0,now,now]);
    res.json({ success: true, id });
  } catch (err) { res.status(500).json({ error: err.message }); }
});
app.put('/api/staff/campaigns/:id', requireStaff, async (req, res) => {
  try {
    const current = await dbGet('SELECT * FROM marketing_campaigns WHERE id = ?', [req.params.id]);
    if (!current) return res.status(404).json({ error: 'Campaña no encontrada.' });
    const c = req.body || {}; const title = cleanText(c.title ?? current.title,120); const caption = cleanText(c.caption ?? current.caption,2000);
    if (!title || !caption) return res.status(400).json({ error: 'Título y texto de campaña son obligatorios.' });
    const consent = (c.consentConfirmed ?? current.consentConfirmed) ? 1 : 0; const galleryId = cleanText(c.galleryId ?? current.galleryId,100);
    const status = ['Borrador','Aprobada','Programada','Archivada'].includes(c.status) ? c.status : current.status;
    const instagramEnabled = (c.instagramEnabled ?? current.instagramEnabled) && consent && galleryId && String(c.channel ?? current.channel).toLowerCase().includes('instagram') ? 1 : 0;
    await dbRun('UPDATE marketing_campaigns SET title=?,caption=?,channel=?,status=?,scheduledAt=?,galleryId=?,instagramEnabled=?,consentConfirmed=?,updatedAt=? WHERE id=?', [title,caption,cleanText(c.channel ?? current.channel,40),status,cleanText(c.scheduledAt ?? current.scheduledAt,30),galleryId,instagramEnabled,consent,new Date().toISOString(),req.params.id]);
    res.json({ success: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});
app.delete('/api/staff/campaigns/:id', requireStaff, async (req, res) => {
  try { await dbRun('DELETE FROM marketing_campaigns WHERE id = ?', [req.params.id]); res.json({ success: true }); }
  catch (err) { res.status(500).json({ error: err.message }); }
});

// ==================== FEED PaBLICO (para instagram-autopilot / servicios externos) ====================
// Ver I:\instagram-autopilot\INTEGRATION.md para el contrato de este endpoint.
app.get('/api/public/content-feed', async (req, res) => {
  try {
    const configuredKey = process.env.CONTENT_FEED_API_KEY || '';
    const providedKey = req.header('x-api-key') || '';
    if (!configuredKey) {
      return res.status(503).json({ error: 'El acceso al feed no está configurado en el servidor.' });
    }
    const expected = Buffer.from(configuredKey);
    const provided = Buffer.from(providedKey);
    if (expected.length !== provided.length || !crypto.timingSafeEqual(expected, provided)) {
      return res.status(401).json({ error: 'API key inválida' });
    }
    const approvedCampaigns = await dbAll("SELECT c.*, g.title AS imageTitle FROM marketing_campaigns c INNER JOIN gallery g ON g.id = c.galleryId WHERE (c.status = 'Aprobada' OR (c.status = 'Programada' AND c.scheduledAt IS NOT NULL AND datetime(replace(c.scheduledAt, 'T', ' ')) <= datetime(?))) AND c.instagramEnabled = 1 AND c.consentConfirmed = 1 ORDER BY c.updatedAt DESC", [madridDateTime()]);
    const baseUrl = `${req.protocol}://${req.get('host')}`;
    const campaignItems = approvedCampaigns.map((c) => ({
      id: c.id, type: 'approved_campaign', title: c.title, context: c.caption,
      imageUrl: `${baseUrl}/api/gallery/${encodeURIComponent(c.galleryId)}/image`,
      createdAt: c.updatedAt, consent: Boolean(c.consentConfirmed), channel: c.channel
    }));
    res.json(campaignItems);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Sirve la foto de galera como imagen real (necesario para que Instagram/el
// servicio externo puedan descargarla por URL pública, no vale el base64)
app.get('/api/gallery/:id/image', async (req, res) => {
  try {
    const photo = await dbGet('SELECT photoBase64 FROM gallery WHERE id = ?', [req.params.id]);
    if (!photo?.photoBase64) return res.status(404).send('Foto no encontrada');
    const match = photo.photoBase64.match(/^data:(image\/\w+);base64,(.+)$/);
    if (!match) return res.status(500).send('Formato de imagen no reconocido');
    const [, mime, base64Data] = match;
    res.set('Content-Type', mime);
    res.set('Cache-Control', 'public, max-age=3600');
    res.send(Buffer.from(base64Data, 'base64'));
  } catch (err) {
    res.status(500).send('Error interno');
  }
});

// GALERA
app.get('/api/gallery', async (req, res) => {
  try {
    const photos = await dbAll('SELECT * FROM gallery ORDER BY displayOrder ASC');
    res.json(photos);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/gallery', requireStaff, async (req, res) => {
  try {
    const { id, photoBase64, title, caption } = req.body;
    const order = await dbGet('SELECT MAX(displayOrder) as max FROM gallery');
    const displayOrder = (order?.max || 0) + 1;

    await dbRun(
      'INSERT INTO gallery (id, photoBase64, title, caption, uploadedAt, displayOrder) VALUES (?, ?, ?, ?, ?, ?)',
      [id, photoBase64, title || '', caption || '', new Date().toISOString(), displayOrder]
    );

    res.json({ success: true, id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/gallery/:id', requireStaff, async (req, res) => {
  try {
    await dbRun('DELETE FROM gallery WHERE id = ?', [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// SOLICITUDES DE CITA PÚBLICAS
const bookingRequestAttempts = new Map();
const bookingRequestRateLimit = (req, res, next) => {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const current = bookingRequestAttempts.get(ip);
  if (!current || now - current.startedAt > 15 * 60 * 1000) {
    bookingRequestAttempts.set(ip, { startedAt: now, count: 1 });
    return next();
  }
  if (current.count >= 5) {
    const retryAfter = Math.ceil((15 * 60 * 1000 - (now - current.startedAt)) / 1000);
    res.set('Retry-After', String(retryAfter));
    return res.status(429).json({ error: 'Has enviado varias solicitudes. Espera unos minutos antes de volver a intentarlo.' });
  }
  current.count += 1;
  next();
};

app.post('/api/booking-request', bookingRequestRateLimit, async (req, res) => {
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const clientName = String(body.clientName || '').trim();
    const clientPhone = String(body.clientPhone || '').trim();
    const clientEmail = String(body.clientEmail || '').trim().toLowerCase();
    const serviceType = String(body.serviceType || '').trim();
    const preferredDate = String(body.preferredDate || '').trim();
    const preferredTime = String(body.preferredTime || '').trim();
    const notes = String(body.notes || '').trim();
    const phoneDigits = clientPhone.replace(/\D/g, '');

    if (body.privacyAccepted !== true) {
      return res.status(400).json({ error: 'Es necesario aceptar la política de privacidad.' });
    }
    if (clientName.length < 2 || clientName.length > 120) {
      return res.status(400).json({ error: 'Introduce un nombre válido (máximo 120 caracteres).' });
    }
    if (phoneDigits.length < 9 || phoneDigits.length > 15) {
      return res.status(400).json({ error: 'Introduce un teléfono válido.' });
    }
    if (clientEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clientEmail)) {
      return res.status(400).json({ error: 'Introduce un correo electrónico válido.' });
    }
    if (!serviceType || serviceType.length > 120 || preferredDate.length > 10 || preferredTime.length > 30 || notes.length > 1000) {
      return res.status(400).json({ error: 'Revisa el servicio, la fecha, la hora y las notas (máximo 1.000 caracteres).' });
    }

    if (body.serviceId && preferredDate && preferredTime) {
      const out = await createBooking({
        clientName,clientPhone,clientEmail,serviceType,serviceIds:[String(body.serviceId)],
        date:preferredDate,time:preferredTime,notes,privacyAccepted:true,privacyPolicyVersion:body.privacyPolicyVersion
      },'web');
      if (!out.body.success) return res.status(out.status).json({success:false,error:out.body.error});
      const a = out.body.appointment;
      return res.status(out.status).json({success:true,id:a.id,status:a.status,locator:a.locator});
    }
    // Conserva el formulario histórico sin selección de hueco. No ocupa agenda.
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const privacyPolicyVersion = String(body.privacyPolicyVersion || '2026-11-27').slice(0, 40);

    await dbRun(
      `INSERT INTO booking_requests
       (id, clientName, clientPhone, clientEmail, serviceType, preferredDate, preferredTime, notes, status, createdAt, privacyAcceptedAt, privacyPolicyVersion)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, clientName, clientPhone, clientEmail, serviceType, preferredDate, preferredTime, notes, 'Pendiente', now, now, privacyPolicyVersion]
    );

    const requestEmailVars = {
      clientName,
      clientPhone,
      clientEmail,
      serviceType,
      preferredDate: preferredDate || 'a confirmar',
      preferredTime: preferredTime || 'a confirmar',
      notes: notes || 'Sin comentarios',
      requestId: id
    };

    const salonNotificationEmail = process.env.SALON_NOTIFICATION_EMAIL?.trim();
    const emailResults = await Promise.all([
      sendEmail({
        to: clientEmail,
        subject: 'Hemos recibido tu solicitud de cita - Bettynails',
        templateName: 'booking-confirmation.html',
        vars: requestEmailVars
      }),
      sendEmail({
        to: salonNotificationEmail,
        subject: `Nueva solicitud de cita - ${clientName}`,
        templateName: 'booking-request-owner.html',
        vars: requestEmailVars
      })
    ]);
    console.log('[booking-request] Resultado de correos:', JSON.stringify({
      client: emailResults[0].success,
      salon: emailResults[1].success,
      recipientConfigured: Boolean(salonNotificationEmail)
    }));

    res.status(201).json({ success: true, id });
  } catch (err) {
    console.error('Error guardando solicitud de cita:', err);
    res.status(500).json({ error: 'No se pudo enviar la solicitud. Inténtalo de nuevo más tarde.' });
  }
});

app.get('/api/booking-requests', requireStaff, async (req, res) => {
  try {
    const requests = await dbAll('SELECT * FROM booking_requests ORDER BY createdAt DESC');
    res.json(requests);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/booking-requests/:id', requireStaff, async (req, res) => {
  try {
    const { status } = req.body;

    await dbRun(
      'UPDATE booking_requests SET status = ?, respondedAt = ? WHERE id = ?',
      [status, new Date().toISOString(), req.params.id]
    );

    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/booking-requests/:id', requireStaff, async (req, res) => {
  try {
    await dbRun('DELETE FROM booking_requests WHERE id = ?', [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// SALUD
app.get('/api/health', async (req, res) => {
  try {
    await dbGet('SELECT 1 AS ready');
    res.json({ status: 'OK', timestamp: new Date().toISOString() });
  } catch {
    res.status(503).json({ status: 'UNAVAILABLE' });
  }
});

// Frontend de produccin: mismo origen que la API, compatible con Cloudflare/EasyPanel.
const distPath = path.join(__dirname, 'dist');
if (fs.existsSync(distPath)) {
  const publicOrigin = publicSiteOrigin(process.env.PUBLIC_SITE_ORIGIN);
  const shellPath = path.join(distPath, 'index.html');
  const shell = fs.readFileSync(shellPath, 'utf8');
  app.get('/robots.txt', (req, res) => res.type('text/plain').send(renderRobots(publicOrigin)));
  app.get('/sitemap.xml', (req, res) => res.type('application/xml').send(renderSitemap(publicOrigin)));

  // Serve initial, semantically readable HTML for the exact public homepage.
  // The normal Vite script still mounts the unchanged interactive React app.
  app.get(['/', '/index.html'], async (req, res) => {
    if (req.query.preview !== undefined || (req.query.view !== undefined && req.query.view !== 'home')) {
      res.set('X-Robots-Tag', 'noindex, follow');
      return res.sendFile(shellPath);
    }
    try {
      const today = madridToday();
      const [site, config, services, offers, gallery] = await Promise.all([
        loadSiteContent(),
        dbGet('SELECT phone, whatsapp, hours FROM salón_config WHERE id = ?', ['main']),
        dbAll('SELECT id, name, description, shortDescription, duration, price, category, icon, active FROM services WHERE active = 1 ORDER BY sortOrder ASC, name ASC'),
        dbAll("SELECT id, title, description, badge, discountValue, endDate FROM offers WHERE active = 1 AND showOnHome = 1 AND (startDate IS NULL OR startDate = '' OR startDate <= ?) AND (endDate IS NULL OR endDate = '' OR endDate >= ?) ORDER BY updatedAt DESC", [today, today]),
        dbAll("SELECT id, title, caption FROM gallery WHERE photoBase64 IS NOT NULL AND photoBase64 <> '' ORDER BY displayOrder ASC")
      ]);
      res.set('Cache-Control', 'no-cache');
      return res.type('html').send(renderPublicDocument(shell, { content: site.content, config: config || {}, services, offers, gallery }, publicOrigin));
    } catch (error) {
      // Never replace valid live booking functionality with a failing SEO feature.
      console.error('Error renderizando portada pública:', error.message);
      res.set('X-Robots-Tag', 'noindex, follow');
      return res.sendFile(shellPath);
    }
  });
  app.use(express.static(distPath, { index: false }));
  app.get('*', (req, res) => {
    if (req.path.startsWith('/api/')) {
      return res.status(404).json({ error: 'Ruta API no encontrada' });
    }
    res.set('X-Robots-Tag', 'noindex, follow');
    return res.sendFile(shellPath);
  });
}

// Inicializar y escuchar
initDatabase().then(() => {
  app.listen(PORT, HOST, () => {
    console.log(`Servidor Express en http://${HOST}:${PORT}`);
    console.log(`API Base: http://localhost:${PORT}/api`);
    console.log('Base de datos SQLite persistente:', dbPath);
  });
});
