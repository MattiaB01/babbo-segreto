import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {
  db,
  generateEventCode,
  generateMasterKey,
  generatePin,
  hashSecret,
  normalizeName,
  signMasterToken,
  verifyMasterToken,
  verifySecret,
} from './server/db';
import { analyzeDrawFeasibility, solveSecretSantaDraw } from './server/draw';
import { dispatchEventEmail, getSmtpStatus, isSmtpConfigured, logSmtpStartupStatus, sendSmtpTestEmail } from './server/email';
import type {
  EmailLogRecord,
  EventStatus,
  ExclusionRecord,
  MasterDashboardData,
  ParticipantRecord,
  PublicEventSummary,
} from './src/types';

interface EventRow {
  id: string;
  code: string;
  title: string;
  description: string;
  budget: string;
  exchange_date: string;
  master_name: string;
  master_email: string;
  master_key_hash: string;
  status: EventStatus;
  auto_exclude_families: number;
  created_at: string;
  drawn_at: string | null;
}

interface ParticipantRow {
  id: string;
  event_id: string;
  name: string;
  name_normalized: string;
  email: string;
  family_group: string;
  wishlist: string;
  pin_hash: string;
  source: 'self' | 'master' | 'master_invite';
  is_master: number;
  assigned_to_id: string | null;
  revealed_at: string | null;
  created_at: string;
}

interface ExclusionRow {
  id: string;
  event_id: string;
  giver_id: string;
  blocked_id: string;
  reason: 'manual' | 'family';
}

interface EmailLogRow {
  id: string;
  event_id: string;
  recipient_name: string;
  recipient_email: string;
  type: EmailLogRecord['type'];
  subject: string;
  body_html: string;
  body_text: string;
  status: 'sent' | 'preview' | 'failed';
  error_message: string | null;
  created_at: string;
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

function cleanText(value: unknown, maxLen = 200): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function validatePinFormat(pin: string): boolean {
  return /^[A-Za-z0-9]{4,8}$/.test(pin.trim());
}

function getEventByCode(rawCode: string): EventRow | undefined {
  const code = rawCode.trim().toUpperCase();
  return db.prepare('SELECT * FROM events WHERE code = ?').get(code) as EventRow | undefined;
}

function toPublicEventSummary(row: EventRow): PublicEventSummary {
  const stats = db
    .prepare(
      'SELECT COUNT(*) as total, SUM(CASE WHEN revealed_at IS NOT NULL THEN 1 ELSE 0 END) as revealed FROM participants WHERE event_id = ?'
    )
    .get(row.id) as { total: number; revealed: number | null };

  return {
    id: row.id,
    code: row.code,
    title: row.title,
    description: row.description,
    budget: row.budget,
    exchangeDate: row.exchange_date,
    masterName: row.master_name,
    status: row.status,
    autoExcludeFamilies: Boolean(row.auto_exclude_families),
    participantCount: stats?.total ?? 0,
    revealedCount: stats?.revealed ?? 0,
    createdAt: row.created_at,
    drawnAt: row.drawn_at,
  };
}

function toParticipantRecord(row: ParticipantRow): ParticipantRecord {
  return {
    id: row.id,
    eventId: row.event_id,
    name: row.name,
    email: row.email,
    familyGroup: row.family_group,
    wishlist: row.wishlist,
    source: row.source,
    isMaster: Boolean(row.is_master),
    hasRevealed: Boolean(row.revealed_at),
    revealedAt: row.revealed_at,
    createdAt: row.created_at,
  };
}

function toExclusionRecord(row: ExclusionRow): ExclusionRecord {
  return {
    id: row.id,
    eventId: row.event_id,
    giverId: row.giver_id,
    blockedId: row.blocked_id,
    reason: row.reason,
  };
}

function toEmailLogRecord(row: EmailLogRow): EmailLogRecord {
  return {
    id: row.id,
    eventId: row.event_id,
    recipientName: row.recipient_name,
    recipientEmail: row.recipient_email,
    type: row.type,
    subject: row.subject,
    // Never expose credential-bearing email content to the Master dashboard.
    bodyHtml: ['invite', 'pin_reset'].includes(row.type)
      ? '<p>Contenuto riservato: contiene credenziali personali inviate al destinatario.</p>'
      : row.body_html,
    bodyText: ['invite', 'pin_reset'].includes(row.type)
      ? 'Contenuto riservato: contiene credenziali personali inviate al destinatario.'
      : row.body_text,
    status: row.status,
    errorMessage: row.error_message,
    createdAt: row.created_at,
  };
}

function buildMasterDashboardData(event: EventRow): MasterDashboardData {
  const participantRows = db
    .prepare('SELECT * FROM participants WHERE event_id = ? ORDER BY is_master DESC, created_at ASC')
    .all(event.id) as ParticipantRow[];

  const exclusionRows = db
    .prepare('SELECT * FROM exclusions WHERE event_id = ?')
    .all(event.id) as ExclusionRow[];

  const emailLogRows = db
    .prepare('SELECT * FROM email_logs WHERE event_id = ? ORDER BY created_at DESC LIMIT 100')
    .all(event.id) as EmailLogRow[];

  const feasibility = analyzeDrawFeasibility(
    participantRows.map((p) => ({
      id: p.id,
      name: p.name,
      familyGroup: p.family_group,
    })),
    exclusionRows.map((e) => ({
      giverId: e.giver_id,
      blockedId: e.blocked_id,
    })),
    Boolean(event.auto_exclude_families)
  );

  return {
    event: toPublicEventSummary(event),
    participants: participantRows.map(toParticipantRecord),
    exclusions: exclusionRows.map(toExclusionRecord),
    feasibility,
    emailLogs: emailLogRows.map(toEmailLogRecord),
    smtpStatus: getSmtpStatus(),
  };
}

interface AuthedRequest extends Request {
  masterEvent?: EventRow;
}

function requireMasterAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const rawCode = String(req.params.code || '');
  const event = getEventByCode(rawCode);
  if (!event) {
    res.status(404).json({ error: 'Evento non trovato.' });
    return;
  }

  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token || !verifyMasterToken(token, event.id)) {
    res.status(401).json({ error: 'Accesso Master non autorizzato o sessione scaduta.' });
    return;
  }

  req.masterEvent = event;
  next();
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, smtpConfigured: isSmtpConfigured() });
  });

  // Create a new Secret Santa event (creator becomes Master)
  app.post('/api/events', async (req, res) => {
    try {
      const title = cleanText(req.body?.title, 100);
      const description = cleanText(req.body?.description, 400);
      const budget = cleanText(req.body?.budget, 60);
      const exchangeDate = cleanText(req.body?.exchangeDate, 60);
      const masterName = cleanText(req.body?.masterName, 80);
      const masterEmail = cleanText(req.body?.masterEmail, 120).toLowerCase();
      const masterParticipates = Boolean(req.body?.masterParticipates);
      const masterFamilyGroup = cleanText(req.body?.masterFamilyGroup, 60);
      const masterWishlist = cleanText(req.body?.masterWishlist, 250);
      const masterPin = cleanText(req.body?.masterPin, 12);
      const autoExcludeFamilies = req.body?.autoExcludeFamilies !== false;

      if (!title || title.length < 3) {
        res.status(400).json({ error: 'Inserisci un nome valido per l’evento (almeno 3 caratteri).' });
        return;
      }
      if (!masterName || masterName.length < 2) {
        res.status(400).json({ error: 'Inserisci il tuo nome come Master.' });
        return;
      }
      if (!isValidEmail(masterEmail)) {
        res.status(400).json({ error: 'Inserisci un indirizzo email valido per il Master.' });
        return;
      }
      if (masterParticipates && !validatePinFormat(masterPin)) {
        res.status(400).json({ error: 'Il tuo PIN segreto deve avere da 4 a 8 caratteri alfanumerici.' });
        return;
      }

      let code = generateEventCode();
      while (getEventByCode(code)) {
        code = generateEventCode();
      }

      const eventId = crypto.randomUUID();
      const masterKey = generateMasterKey();
      const masterKeyHash = hashSecret(masterKey);
      const now = new Date().toISOString();

      const insertTx = db.transaction(() => {
        db.prepare(
          `INSERT INTO events (id, code, title, description, budget, exchange_date, master_name, master_email, master_key_hash, status, auto_exclude_families, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', ?, ?)`
        ).run(
          eventId,
          code,
          title,
          description,
          budget,
          exchangeDate,
          masterName,
          masterEmail,
          masterKeyHash,
          autoExcludeFamilies ? 1 : 0,
          now
        );

        if (masterParticipates) {
          db.prepare(
            `INSERT INTO participants (id, event_id, name, name_normalized, email, family_group, wishlist, pin_hash, source, is_master, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'master', 1, ?)`
          ).run(
            crypto.randomUUID(),
            eventId,
            masterName,
            normalizeName(masterName),
            masterEmail,
            masterFamilyGroup,
            masterWishlist,
            hashSecret(masterPin),
            now
          );
        }
      });

      insertTx();

      await dispatchEventEmail({
        eventId,
        eventCode: code,
        eventTitle: title,
        recipientName: masterName,
        recipientEmail: masterEmail,
        type: 'master_created',
        masterKey,
        budget,
        exchangeDate,
      });

      const createdEvent = getEventByCode(code)!;
      const masterToken = signMasterToken(eventId, code);

      res.status(201).json({
        masterKey,
        masterToken,
        dashboard: buildMasterDashboardData(createdEvent),
      });
    } catch (err) {
      console.error('Create event error:', err);
      res.status(500).json({ error: 'Errore nella creazione dell’evento.' });
    }
  });

  // Create a real sample family event for instant hands-on testing
  app.post('/api/events/demo', async (_req, res) => {
    try {
      let code = generateEventCode();
      while (getEventByCode(code)) {
        code = generateEventCode();
      }
      const eventId = crypto.randomUUID();
      const masterKey = generateMasterKey();
      const now = new Date().toISOString();
      const title = 'Natale in Famiglia Rossi & Verdi';

      const sampleMembers = [
        { name: 'Marco Rossi', email: 'marco.rossi@example.com', family: 'Famiglia Rossi', wishlist: 'Libri gialli, caffè specialty', pin: generatePin(6), isMaster: 1 },
        { name: 'Elena Rossi', email: 'elena.rossi@example.com', family: 'Famiglia Rossi', wishlist: 'Sciarpa di lana, tisane', pin: generatePin(6), isMaster: 0 },
        { name: 'Giulia Verdi', email: 'giulia.verdi@example.com', family: 'Famiglia Verdi', wishlist: 'Vinili jazz, candele profumate', pin: generatePin(6), isMaster: 0 },
        { name: 'Luca Verdi', email: 'luca.verdi@example.com', family: 'Famiglia Verdi', wishlist: 'Accessori bici o giochi da tavolo', pin: generatePin(6), isMaster: 0 },
        { name: 'Sofia Neri', email: 'sofia.neri@example.com', family: 'Amici', wishlist: 'Cioccolato fondente, taccuino', pin: generatePin(6), isMaster: 0 },
        { name: 'Davide Conti', email: 'davide.conti@example.com', family: 'Amici', wishlist: 'Calzini divertenti, birre artigianali', pin: generatePin(6), isMaster: 0 },
      ];

      const tx = db.transaction(() => {
        db.prepare(
          `INSERT INTO events (id, code, title, description, budget, exchange_date, master_name, master_email, master_key_hash, status, auto_exclude_families, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', 1, ?)`
        ).run(
          eventId,
          code,
          title,
          'Scambio regali della vigilia: nessuna famiglia pesca al proprio interno!',
          '25 €',
          '24 Dicembre 2026',
          'Marco Rossi',
          'marco.rossi@example.com',
          hashSecret(masterKey),
          now
        );

        for (const m of sampleMembers) {
          db.prepare(
            `INSERT INTO participants (id, event_id, name, name_normalized, email, family_group, wishlist, pin_hash, source, is_master, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          ).run(
            crypto.randomUUID(),
            eventId,
            m.name,
            normalizeName(m.name),
            m.email,
            m.family,
            m.wishlist,
            hashSecret(m.pin),
            m.isMaster ? 'master' : 'master_invite',
            m.isMaster,
            now
          );
        }
      });

      tx();

      await dispatchEventEmail({
        eventId,
        eventCode: code,
        eventTitle: title,
        recipientName: 'Marco Rossi',
        recipientEmail: 'marco.rossi@example.com',
        type: 'master_created',
        masterKey,
        budget: '25 €',
        exchangeDate: '24 Dicembre 2026',
      });

      const created = getEventByCode(code)!;
      const masterToken = signMasterToken(eventId, code);
      res.status(201).json({
        masterKey,
        masterToken,
        dashboard: buildMasterDashboardData(created),
      });
    } catch (err) {
      console.error('Demo event error:', err);
      res.status(500).json({ error: 'Errore durante la creazione del gruppo demo.' });
    }
  });

  // Public, one-time invitation refusal. A GET never changes data; only explicit POST confirmation does.
  app.post('/api/invitations/decline', (req, res) => {
    const token = cleanText(req.body?.token, 200);
    if (!token || token.length < 40) {
      res.status(400).json({ error: 'Link di rifiuto non valido o incompleto.' });
      return;
    }

    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const invitation = db.prepare(`
      SELECT t.id AS token_id, t.event_id, t.participant_id, t.expires_at,
             p.name, p.email, p.source, p.is_master,
             e.status AS event_status
      FROM invitation_decline_tokens t
      JOIN participants p ON p.id = t.participant_id AND p.event_id = t.event_id
      JOIN events e ON e.id = t.event_id
      WHERE t.token_hash = ?
    `).get(tokenHash) as {
      token_id: string; event_id: string; participant_id: string; expires_at: string;
      name: string; email: string; source: string; is_master: number; event_status: EventStatus;
    } | undefined;

    if (!invitation || invitation.source !== 'master_invite' || invitation.is_master ||
        new Date(invitation.expires_at).getTime() < Date.now()) {
      res.status(410).json({ error: 'Questo link non è più valido. Potrebbe essere già stato utilizzato o essere scaduto.' });
      return;
    }

    const declineTx = db.transaction(() => {
      db.prepare('DELETE FROM email_logs WHERE event_id = ? AND recipient_email = ? AND recipient_name = ?')
        .run(invitation.event_id, invitation.email, invitation.name);

      if (invitation.event_status === 'drawn') {
        // Preserve the assignment node after the draw, but erase identifying data.
        const anonymizedName = `Partecipante rimosso ${invitation.participant_id.slice(0, 8)}`;
        db.prepare(`
          UPDATE participants
          SET name = ?, name_normalized = ?, email = '', family_group = '', wishlist = '',
              pin_hash = ?, revealed_at = NULL
          WHERE id = ? AND event_id = ?
        `).run(anonymizedName, normalizeName(anonymizedName), hashSecret(crypto.randomUUID()), invitation.participant_id, invitation.event_id);
      } else {
        db.prepare('DELETE FROM participants WHERE id = ? AND event_id = ?')
          .run(invitation.participant_id, invitation.event_id);
      }
      db.prepare('DELETE FROM invitation_decline_tokens WHERE id = ?').run(invitation.token_id);
    });

    declineTx();
    db.pragma('wal_checkpoint(TRUNCATE)');
    res.json({
      message: invitation.event_status === 'drawn'
        ? 'Invito rifiutato. I tuoi dati personali sono stati rimossi; gli abbinamenti già effettuati restano invariati.'
        : 'Invito rifiutato. La tua email e i dati associati sono stati eliminati dal gruppo.',
    });
  });

  // Public event lookup (never leaks emails, PINs, or pairings)
  app.get('/api/events/:code', (req, res) => {
    const event = getEventByCode(String(req.params.code || ''));
    if (!event) {
      res.status(404).json({ error: 'Nessun evento trovato con questo codice.' });
      return;
    }
    res.json({ event: toPublicEventSummary(event) });
  });

  // Participant self-registration
  app.post('/api/events/:code/join', async (req, res) => {
    try {
      const event = getEventByCode(String(req.params.code || ''));
      if (!event) {
        res.status(404).json({ error: 'Codice evento non valido.' });
        return;
      }
      if (event.status !== 'open') {
        res.status(403).json({
          error: 'Le iscrizioni per questo gruppo sono state chiuse dal Master. Non è più possibile iscriversi.',
        });
        return;
      }

      const name = cleanText(req.body?.name, 80);
      const email = cleanText(req.body?.email, 120).toLowerCase();
      const familyGroup = cleanText(req.body?.familyGroup, 60);
      const wishlist = cleanText(req.body?.wishlist, 250);
      const pin = cleanText(req.body?.pin, 12);

      if (!name || name.length < 2) {
        res.status(400).json({ error: 'Inserisci il tuo nome (almeno 2 caratteri).' });
        return;
      }
      if (!isValidEmail(email)) {
        res.status(400).json({ error: 'Inserisci un indirizzo email valido.' });
        return;
      }
      if (!validatePinFormat(pin)) {
        res.status(400).json({ error: 'Il PIN segreto deve avere da 4 a 8 caratteri alfanumerici.' });
        return;
      }

      const norm = normalizeName(name);
      const existing = db
        .prepare('SELECT id FROM participants WHERE event_id = ? AND name_normalized = ?')
        .get(event.id, norm);

      if (existing) {
        res.status(409).json({
          error: 'Esiste già un partecipante con questo nome nel gruppo. Usa il tuo nome completo o aggiungi l’iniziale del cognome.',
        });
        return;
      }

      const id = crypto.randomUUID();
      const now = new Date().toISOString();

      db.prepare(
        `INSERT INTO participants (id, event_id, name, name_normalized, email, family_group, wishlist, pin_hash, source, is_master, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'self', 0, ?)`
      ).run(id, event.id, name, norm, email, familyGroup, wishlist, hashSecret(pin), now);

      await dispatchEventEmail({
        eventId: event.id,
        eventCode: event.code,
        eventTitle: event.title,
        recipientName: name,
        recipientEmail: email,
        type: 'joined',
        budget: event.budget,
        exchangeDate: event.exchange_date,
      });

      res.status(201).json({
        message: 'Iscrizione completata! Conserva il tuo PIN segreto.',
        event: toPublicEventSummary(event),
      });
    } catch (err) {
      console.error('Join event error:', err);
      res.status(500).json({ error: 'Errore durante la registrazione al gruppo.' });
    }
  });

  // Reveal Secret Santa match using Name + Secret PIN
  app.post('/api/events/:code/reveal', (req, res) => {
    const event = getEventByCode(String(req.params.code || ''));
    if (!event) {
      res.status(404).json({ error: 'Codice evento non trovato.' });
      return;
    }

    if (event.status !== 'drawn') {
      res.status(400).json({
        error:
          event.status === 'open'
            ? 'Il gruppo è ancora aperto alle iscrizioni: il Master non ha ancora avviato l’estrazione.'
            : 'Le iscrizioni sono chiuse, ma il Master non ha ancora avviato l’estrazione.',
      });
      return;
    }

    const name = cleanText(req.body?.name, 80);
    const pin = cleanText(req.body?.pin, 12);

    if (!name || !pin) {
      res.status(400).json({ error: 'Inserisci sia il tuo Nome che il tuo PIN segreto.' });
      return;
    }

    const giver = db
      .prepare('SELECT * FROM participants WHERE event_id = ? AND name_normalized = ?')
      .get(event.id, normalizeName(name)) as ParticipantRow | undefined;

    if (!giver || !verifySecret(pin, giver.pin_hash)) {
      res.status(401).json({ error: 'Nome o PIN segreto non corretti. Verifica di aver inserito il PIN scelto o ricevuto via email.' });
      return;
    }

    if (!giver.assigned_to_id) {
      res.status(500).json({ error: 'Abbinamento non ancora disponibile per questo partecipante.' });
      return;
    }

    const recipient = db
      .prepare('SELECT * FROM participants WHERE id = ? AND event_id = ?')
      .get(giver.assigned_to_id, event.id) as ParticipantRow | undefined;

    if (!recipient) {
      res.status(500).json({ error: 'Destinatario estratto non trovato.' });
      return;
    }

    if (!giver.revealed_at) {
      db.prepare('UPDATE participants SET revealed_at = ? WHERE id = ?').run(
        new Date().toISOString(),
        giver.id
      );
    }

    res.json({
      giver: {
        name: giver.name,
        familyGroup: giver.family_group,
      },
      recipient: {
        name: recipient.name,
        familyGroup: recipient.family_group,
        wishlist: recipient.wishlist,
      },
      event: {
        code: event.code,
        title: event.title,
        budget: event.budget,
        exchangeDate: event.exchange_date,
        masterName: event.master_name,
      },
    });
  });

  // Participant requests erasure using the same Name + PIN credentials used for reveal.
  app.delete('/api/events/:code/participants/me', (req, res) => {
    const event = getEventByCode(String(req.params.code || ''));
    if (!event) {
      res.status(404).json({ error: 'Evento non trovato.' });
      return;
    }

    const name = cleanText(req.body?.name, 80);
    const pin = cleanText(req.body?.pin, 12);
    if (!name || !pin) {
      res.status(400).json({ error: 'Inserisci nome e PIN per confermare la cancellazione.' });
      return;
    }

    const participant = db.prepare(
      'SELECT * FROM participants WHERE event_id = ? AND name_normalized = ?'
    ).get(event.id, normalizeName(name)) as ParticipantRow | undefined;

    if (!participant || !verifySecret(pin, participant.pin_hash)) {
      res.status(401).json({ error: 'Nome o PIN non corretti.' });
      return;
    }

    // The event owner has separate identity data on the event itself; they must delete the event.
    if (participant.is_master) {
      res.status(409).json({
        error: 'Sei il Master di questo evento. Per eliminare anche i tuoi dati personali, usa “Elimina evento” dalla Console Master.',
      });
      return;
    }

    const eraseTx = db.transaction(() => {
      db.prepare(
        'DELETE FROM email_logs WHERE event_id = ? AND (recipient_email = ? OR recipient_name = ?)'
      ).run(event.id, participant.email, participant.name);

      if (event.status === 'drawn') {
        // Keep the assignment node so other participants’ already-issued matches remain valid,
        // but remove the participant’s identifying data and credentials.
        const anonymizedName = `Partecipante rimosso ${participant.id.slice(0, 8)}`;
        db.prepare(`
          UPDATE participants
          SET name = ?, name_normalized = ?, email = '', family_group = '',
              wishlist = '', pin_hash = ?, revealed_at = NULL
          WHERE id = ? AND event_id = ?
        `).run(
          anonymizedName,
          normalizeName(anonymizedName),
          hashSecret(crypto.randomUUID()),
          participant.id,
          event.id
        );
      } else {
        db.prepare('DELETE FROM participants WHERE id = ? AND event_id = ?').run(
          participant.id,
          event.id
        );
      }
    });

    eraseTx();
    db.pragma('wal_checkpoint(TRUNCATE)');
    res.json({
      message: event.status === 'drawn'
        ? 'I tuoi dati personali sono stati cancellati e anonimizzati. Gli abbinamenti restano invariati; chi era stato abbinato a te vedrà un nominativo anonimizzato.'
        : 'La tua partecipazione e i tuoi dati sono stati eliminati.',
    });
  });

  // Master login with Event Code + Master Secret Key
  app.post('/api/events/:code/master/auth', (req, res) => {
    const event = getEventByCode(String(req.params.code || ''));
    if (!event) {
      res.status(404).json({ error: 'Evento non trovato.' });
      return;
    }

    const masterKey = cleanText(req.body?.masterKey, 40).toUpperCase();
    if (!masterKey || !verifySecret(masterKey, event.master_key_hash)) {
      res.status(401).json({ error: 'Chiave Master non valida.' });
      return;
    }

    const masterToken = signMasterToken(event.id, event.code);
    res.json({
      masterToken,
      dashboard: buildMasterDashboardData(event),
    });
  });

  // Master deletes the event and all related data (participants, assignments, exclusions, email logs).
  app.delete('/api/events/:code/master', requireMasterAuth, (req: AuthedRequest, res) => {
    const event = req.masterEvent!;
    const result = db.prepare('DELETE FROM events WHERE id = ?').run(event.id);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Evento non trovato.' });
      return;
    }
    db.pragma('wal_checkpoint(TRUNCATE)');
    res.json({ message: 'Evento e dati collegati eliminati.' });
  });

  // Protected Master Dashboard fetch
  app.get('/api/events/:code/master', requireMasterAuth, (req: AuthedRequest, res) => {
    res.json(buildMasterDashboardData(req.masterEvent!));
  });

  // Update event settings
  app.patch('/api/events/:code/master/settings', requireMasterAuth, (req: AuthedRequest, res) => {
    const event = req.masterEvent!;
    const title = cleanText(req.body?.title, 100) || event.title;
    const description =
      typeof req.body?.description === 'string' ? cleanText(req.body.description, 400) : event.description;
    const budget = typeof req.body?.budget === 'string' ? cleanText(req.body.budget, 60) : event.budget;
    const exchangeDate =
      typeof req.body?.exchangeDate === 'string' ? cleanText(req.body.exchangeDate, 60) : event.exchange_date;

    let autoExcludeFamilies = event.auto_exclude_families;
    if (typeof req.body?.autoExcludeFamilies === 'boolean') {
      if (event.status === 'drawn' && Boolean(event.auto_exclude_families) !== req.body.autoExcludeFamilies) {
        res.status(400).json({ error: 'Non puoi modificare le esclusioni dopo l’estrazione.' });
        return;
      }
      autoExcludeFamilies = req.body.autoExcludeFamilies ? 1 : 0;
    }

    db.prepare(
      'UPDATE events SET title = ?, description = ?, budget = ?, exchange_date = ?, auto_exclude_families = ? WHERE id = ?'
    ).run(title, description, budget, exchangeDate, autoExcludeFamilies, event.id);

    const updated = getEventByCode(event.code)!;
    res.json(buildMasterDashboardData(updated));
  });

  // Master adds / invites a participant
  app.post('/api/events/:code/master/participants', requireMasterAuth, async (req: AuthedRequest, res) => {
    const event = req.masterEvent!;
    if (event.status === 'drawn') {
      res.status(400).json({ error: 'Estrazione già avvenuta: non puoi aggiungere nuovi partecipanti.' });
      return;
    }

    const name = cleanText(req.body?.name, 80);
    const email = cleanText(req.body?.email, 120).toLowerCase();
    const familyGroup = cleanText(req.body?.familyGroup, 60);
    const wishlist = cleanText(req.body?.wishlist, 250);
    // The PIN is generated server-side and delivered only to the participant by email.
    const pin = generatePin(6);

    if (!getSmtpStatus().configured) {
      res.status(503).json({
        error: 'Invito non disponibile: configura l’invio email oppure condividi il link pubblico, così il partecipante potrà iscriversi e scegliere il proprio PIN.',
      });
      return;
    }

    if (!name || name.length < 2) {
      res.status(400).json({ error: 'Inserisci il nome del partecipante.' });
      return;
    }
    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Inserisci un indirizzo email valido.' });
      return;
    }
    const norm = normalizeName(name);
    const existing = db
      .prepare('SELECT id FROM participants WHERE event_id = ? AND name_normalized = ?')
      .get(event.id, norm);

    if (existing) {
      res.status(409).json({ error: `Esiste già un membro chiamato "${name}".` });
      return;
    }

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    // High-entropy, one-time invitation refusal token. Only its SHA-256 hash is stored.
    const declineToken = crypto.randomBytes(32).toString('base64url');
    const declineTokenHash = crypto.createHash('sha256').update(declineToken).digest('hex');
    const declineUrl = `${(process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, '')}/?decline=${encodeURIComponent(declineToken)}`;

    const createInviteTx = db.transaction(() => {
      db.prepare(
        `INSERT INTO participants (id, event_id, name, name_normalized, email, family_group, wishlist, pin_hash, source, is_master, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'master_invite', 0, ?)`
      ).run(id, event.id, name, norm, email, familyGroup, wishlist, hashSecret(pin), now);
      db.prepare(
        `INSERT INTO invitation_decline_tokens (id, event_id, participant_id, token_hash, expires_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(crypto.randomUUID(), event.id, id, declineTokenHash, new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString(), now);
    });
    createInviteTx();

    const delivery = await dispatchEventEmail({
      eventId: event.id,
      eventCode: event.code,
      eventTitle: event.title,
      recipientName: name,
      recipientEmail: email,
      type: 'invite',
      pin,
      budget: event.budget,
      exchangeDate: event.exchange_date,
      declineUrl,
    });

    if (delivery.status !== 'sent') {
      db.prepare('DELETE FROM participants WHERE id = ? AND event_id = ?').run(id, event.id);
      res.status(502).json({
        error: 'Invito non inviato: il partecipante non è stato aggiunto. Verifica la configurazione email e riprova.',
      });
      return;
    }

    const refreshed = getEventByCode(event.code)!;
    res.status(201).json({
      message: 'Partecipante aggiunto. Il PIN è stato inviato direttamente al suo indirizzo email.',
      dashboard: buildMasterDashboardData(refreshed),
    });
  });

  // Master updates a participant in the database
  app.patch(
    '/api/events/:code/master/participants/:participantId',
    requireMasterAuth,
    (req: AuthedRequest, res) => {
      const event = req.masterEvent!;
      const participantId = String(req.params.participantId || '');

      const existing = db
        .prepare('SELECT * FROM participants WHERE id = ? AND event_id = ?')
        .get(participantId, event.id) as ParticipantRow | undefined;

      if (!existing) {
        res.status(404).json({ error: 'Partecipante non trovato.' });
        return;
      }

      const name = cleanText(req.body?.name, 80) || existing.name;
      const email = req.body?.email ? cleanText(req.body.email, 120).toLowerCase() : existing.email;
      const familyGroup =
        typeof req.body?.familyGroup === 'string'
          ? cleanText(req.body.familyGroup, 60)
          : existing.family_group;
      const wishlist =
        typeof req.body?.wishlist === 'string' ? cleanText(req.body.wishlist, 250) : existing.wishlist;

      if (!isValidEmail(email)) {
        res.status(400).json({ error: 'Indirizzo email non valido.' });
        return;
      }

      const norm = normalizeName(name);
      const duplicate = db
        .prepare('SELECT id FROM participants WHERE event_id = ? AND name_normalized = ? AND id != ?')
        .get(event.id, norm, participantId);

      if (duplicate) {
        res.status(409).json({ error: `Esiste già un altro membro chiamato "${name}".` });
        return;
      }

      db.prepare(
        'UPDATE participants SET name = ?, name_normalized = ?, email = ?, family_group = ?, wishlist = ? WHERE id = ?'
      ).run(name, norm, email, familyGroup, wishlist, participantId);

      const refreshed = getEventByCode(event.code)!;
      res.json(buildMasterDashboardData(refreshed));
    }
  );

  // Master removes a participant (only before draw)
  app.delete(
    '/api/events/:code/master/participants/:participantId',
    requireMasterAuth,
    (req: AuthedRequest, res) => {
      const event = req.masterEvent!;
      if (event.status === 'drawn') {
        res.status(400).json({ error: 'Non puoi rimuovere partecipanti dopo l’estrazione.' });
        return;
      }

      const participantId = String(req.params.participantId || '');
      const result = db
        .prepare('DELETE FROM participants WHERE id = ? AND event_id = ?')
        .run(participantId, event.id);

      if (result.changes === 0) {
        res.status(404).json({ error: 'Partecipante non trovato.' });
        return;
      }

      const refreshed = getEventByCode(event.code)!;
      res.json(buildMasterDashboardData(refreshed));
    }
  );

  // Master may trigger a PIN rotation, but the new credential is delivered only to the participant.
  app.post(
    '/api/events/:code/master/participants/:participantId/reset-pin',
    requireMasterAuth,
    async (req: AuthedRequest, res) => {
      const event = req.masterEvent!;
      const participantId = String(req.params.participantId || '');
      const participant = db
        .prepare('SELECT * FROM participants WHERE id = ? AND event_id = ?')
        .get(participantId, event.id) as ParticipantRow | undefined;

      if (!participant) {
        res.status(404).json({ error: 'Partecipante non trovato.' });
        return;
      }
      if (!getSmtpStatus().configured) {
        res.status(503).json({ error: 'Impossibile inviare un nuovo PIN: il servizio email non è configurato.' });
        return;
      }

      const newPin = generatePin(6);
      const delivery = await dispatchEventEmail({
        eventId: event.id,
        eventCode: event.code,
        eventTitle: event.title,
        recipientName: participant.name,
        recipientEmail: participant.email,
        type: 'pin_reset',
        pin: newPin,
      });

      if (delivery.status !== 'sent') {
        res.status(502).json({ error: 'Il nuovo PIN non è stato inviato. Il PIN precedente resta valido.' });
        return;
      }

      db.prepare('UPDATE participants SET pin_hash = ? WHERE id = ? AND event_id = ?')
        .run(hashSecret(newPin), participant.id, event.id);
      const refreshed = getEventByCode(event.code)!;
      res.json({
        message: `Un nuovo PIN è stato inviato direttamente a ${participant.email}. Non è visibile nella console Master.`,
        dashboard: buildMasterDashboardData(refreshed),
      });
    }
  );

  // Master sends individual reminder email
  app.post(
    '/api/events/:code/master/participants/:participantId/remind',
    requireMasterAuth,
    async (req: AuthedRequest, res) => {
      const event = req.masterEvent!;
      const participantId = String(req.params.participantId || '');

      const participant = db
        .prepare('SELECT * FROM participants WHERE id = ? AND event_id = ?')
        .get(participantId, event.id) as ParticipantRow | undefined;

      if (!participant) {
        res.status(404).json({ error: 'Partecipante non trovato.' });
        return;
      }

      await dispatchEventEmail({
        eventId: event.id,
        eventCode: event.code,
        eventTitle: event.title,
        recipientName: participant.name,
        recipientEmail: participant.email,
        type: event.status === 'drawn' ? 'draw_ready' : 'reminder',
        budget: event.budget,
        exchangeDate: event.exchange_date,
      });

      const refreshed = getEventByCode(event.code)!;
      res.json(buildMasterDashboardData(refreshed));
    }
  );

  // Add manual exclusion (directional or mutual)
  app.post('/api/events/:code/master/exclusions', requireMasterAuth, (req: AuthedRequest, res) => {
    const event = req.masterEvent!;
    if (event.status === 'drawn') {
      res.status(400).json({ error: 'Non puoi modificare le esclusioni dopo l’estrazione.' });
      return;
    }

    const giverId = cleanText(req.body?.giverId, 80);
    const blockedId = cleanText(req.body?.blockedId, 80);
    const mutual = Boolean(req.body?.mutual);

    if (!giverId || !blockedId || giverId === blockedId) {
      res.status(400).json({ error: 'Seleziona due partecipanti diversi tra loro.' });
      return;
    }

    const giver = db
      .prepare('SELECT id FROM participants WHERE id = ? AND event_id = ?')
      .get(giverId, event.id);
    const blocked = db
      .prepare('SELECT id FROM participants WHERE id = ? AND event_id = ?')
      .get(blockedId, event.id);

    if (!giver || !blocked) {
      res.status(404).json({ error: 'Partecipanti non trovati in questo evento.' });
      return;
    }

    const insertEx = db.prepare(
      `INSERT OR IGNORE INTO exclusions (id, event_id, giver_id, blocked_id, reason) VALUES (?, ?, ?, ?, 'manual')`
    );

    const tx = db.transaction(() => {
      insertEx.run(crypto.randomUUID(), event.id, giverId, blockedId);
      if (mutual) {
        insertEx.run(crypto.randomUUID(), event.id, blockedId, giverId);
      }
    });
    tx();

    const refreshed = getEventByCode(event.code)!;
    res.status(201).json(buildMasterDashboardData(refreshed));
  });

  // Delete manual exclusion
  app.delete(
    '/api/events/:code/master/exclusions/:exclusionId',
    requireMasterAuth,
    (req: AuthedRequest, res) => {
      const event = req.masterEvent!;
      if (event.status === 'drawn') {
        res.status(400).json({ error: 'Non puoi modificare le esclusioni dopo l’estrazione.' });
        return;
      }

      const exclusionId = String(req.params.exclusionId || '');
      db.prepare('DELETE FROM exclusions WHERE id = ? AND event_id = ?').run(exclusionId, event.id);

      const refreshed = getEventByCode(event.code)!;
      res.json(buildMasterDashboardData(refreshed));
    }
  );

  // Close group registration (required before Master can trigger the draw)
  app.post('/api/events/:code/master/close', requireMasterAuth, async (req: AuthedRequest, res) => {
    const event = req.masterEvent!;
    if (event.status === 'drawn') {
      res.status(400).json({ error: 'L’estrazione è già stata completata.' });
      return;
    }
    if (event.status === 'closed') {
      res.json(buildMasterDashboardData(event));
      return;
    }

    db.prepare(`UPDATE events SET status = 'closed' WHERE id = ?`).run(event.id);

    const participants = db
      .prepare('SELECT * FROM participants WHERE event_id = ?')
      .all(event.id) as ParticipantRow[];

    for (const p of participants) {
      await dispatchEventEmail({
        eventId: event.id,
        eventCode: event.code,
        eventTitle: event.title,
        recipientName: p.name,
        recipientEmail: p.email,
        type: 'group_closed',
      });
    }

    const refreshed = getEventByCode(event.code)!;
    res.json(buildMasterDashboardData(refreshed));
  });

  // Reopen group registration (only if not yet drawn)
  app.post('/api/events/:code/master/reopen', requireMasterAuth, (req: AuthedRequest, res) => {
    const event = req.masterEvent!;
    if (event.status === 'drawn') {
      res.status(400).json({ error: 'Non è più possibile riaprire il gruppo dopo l’estrazione.' });
      return;
    }
    db.prepare(`UPDATE events SET status = 'open' WHERE id = ?`).run(event.id);
    const refreshed = getEventByCode(event.code)!;
    res.json(buildMasterDashboardData(refreshed));
  });

  // Trigger Secret Santa draw (ONLY Master can start, ONLY after closing group!)
  app.post('/api/events/:code/master/draw', requireMasterAuth, async (req: AuthedRequest, res) => {
    const event = req.masterEvent!;
    if (event.status === 'open') {
      res.status(400).json({
        error: 'Devi prima chiudere il gruppo alle iscrizioni prima di poter avviare l’estrazione.',
      });
      return;
    }
    if (event.status === 'drawn') {
      res.status(400).json({ error: 'L’estrazione è già stata eseguita.' });
      return;
    }

    const participantRows = db
      .prepare('SELECT * FROM participants WHERE event_id = ?')
      .all(event.id) as ParticipantRow[];

    const exclusionRows = db
      .prepare('SELECT * FROM exclusions WHERE event_id = ?')
      .all(event.id) as ExclusionRow[];

    const participants = participantRows.map((p) => ({
      id: p.id,
      name: p.name,
      familyGroup: p.family_group,
    }));

    const exclusions = exclusionRows.map((e) => ({
      giverId: e.giver_id,
      blockedId: e.blocked_id,
    }));

    const feasibility = analyzeDrawFeasibility(
      participants,
      exclusions,
      Boolean(event.auto_exclude_families)
    );

    if (!feasibility.feasible) {
      res.status(400).json({ error: feasibility.reason || 'Impossibile completare l’estrazione.' });
      return;
    }

    const solution = solveSecretSantaDraw(
      participants,
      exclusions,
      Boolean(event.auto_exclude_families)
    );

    if (!solution) {
      res.status(400).json({ error: 'Nessun abbinamento valido trovato con le esclusioni correnti.' });
      return;
    }

    const now = new Date().toISOString();
    const updateAssignment = db.prepare('UPDATE participants SET assigned_to_id = ? WHERE id = ? AND event_id = ?');

    const drawTx = db.transaction(() => {
      for (const [giverId, recipientId] of solution.entries()) {
        updateAssignment.run(recipientId, giverId, event.id);
      }
      db.prepare(`UPDATE events SET status = 'drawn', drawn_at = ? WHERE id = ?`).run(now, event.id);
    });

    drawTx();

    // Automatically send email notifications to every participant
    for (const p of participantRows) {
      await dispatchEventEmail({
        eventId: event.id,
        eventCode: event.code,
        eventTitle: event.title,
        recipientName: p.name,
        recipientEmail: p.email,
        type: 'draw_ready',
        budget: event.budget,
        exchangeDate: event.exchange_date,
      });
    }

    const refreshed = getEventByCode(event.code)!;
    res.json(buildMasterDashboardData(refreshed));
  });

  // Bulk reminder email to pending or all participants
  app.post('/api/events/:code/master/remind-all', requireMasterAuth, async (req: AuthedRequest, res) => {
    const event = req.masterEvent!;
    const participants = db
      .prepare('SELECT * FROM participants WHERE event_id = ?')
      .all(event.id) as ParticipantRow[];

    const targets =
      event.status === 'drawn' ? participants.filter((p) => !p.revealed_at) : participants;

    for (const p of targets) {
      await dispatchEventEmail({
        eventId: event.id,
        eventCode: event.code,
        eventTitle: event.title,
        recipientName: p.name,
        recipientEmail: p.email,
        type: event.status === 'drawn' ? 'draw_ready' : 'reminder',
        budget: event.budget,
        exchangeDate: event.exchange_date,
      });
    }

    const refreshed = getEventByCode(event.code)!;
    res.json({
      notifiedCount: targets.length,
      dashboard: buildMasterDashboardData(refreshed),
    });
  });

  // Test SMTP connection and send diagnostic test email to Master
  app.post('/api/events/:code/master/test-email', requireMasterAuth, async (req: AuthedRequest, res) => {
    const event = req.masterEvent!;
    const result = await sendSmtpTestEmail({
      eventId: event.id,
      eventCode: event.code,
      eventTitle: event.title,
      recipientName: event.master_name,
      recipientEmail: event.master_email,
    });

    const refreshed = getEventByCode(event.code)!;
    res.json({
      ...result,
      dashboard: buildMasterDashboardData(refreshed),
    });
  });

  // Vite dev middleware or static production serving
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build mancante.');
      }
    });
  }

  const PORT = Number(process.env.PORT || 3000);
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Babbo Segreto server listening on http://0.0.0.0:${PORT}`);
    logSmtpStartupStatus();
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
