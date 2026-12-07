import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import nodemailer from 'nodemailer';
import { db } from './db';

export type EmailType =
  | 'master_created'
  | 'invite'
  | 'joined'
  | 'group_closed'
  | 'draw_ready'
  | 'pin_reset'
  | 'reminder';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getSmtpConfig() {
  const host = (process.env.SMTP_HOST || '').trim();
  const port = Number((process.env.SMTP_PORT || '587').trim()) || 587;
  const secureEnv = (process.env.SMTP_SECURE || '').trim().toLowerCase();
  const secure = port === 465 ? true : port === 587 ? false : secureEnv === 'true';
  const user = (process.env.SMTP_USER || '').trim();
  const pass = (process.env.SMTP_PASS || '').trim();
  const from = (process.env.SMTP_FROM || '').trim() || user;

  const missingKeys: string[] = [];
  if (!host) missingKeys.push('SMTP_HOST');
  if (!user) missingKeys.push('SMTP_USER');
  if (!pass) missingKeys.push('SMTP_PASS');

  return {
    configured: missingKeys.length === 0,
    missingKeys,
    host,
    port,
    secure,
    user,
    pass,
    from,
  };
}

export function isSmtpConfigured(): boolean {
  return getSmtpConfig().configured;
}

export function getSmtpStatus() {
  const cfg = getSmtpConfig();
  return {
    configured: cfg.configured,
    host: cfg.host || undefined,
    port: cfg.port,
    missingKeys: cfg.missingKeys,
  };
}

export function logSmtpStartupStatus() {
  const envPath = path.resolve(process.cwd(), '.env');
  const hasEnvFile = fs.existsSync(envPath);
  const cfg = getSmtpConfig();
  if (cfg.configured) {
    console.log(`[SMTP] Configurazione rilevata: ${cfg.host}:${cfg.port} (secure=${cfg.secure}, from="${cfg.from}")`);
  } else {
    console.log(
      `[SMTP] Non configurato (modalità anteprima locale). Variabili mancanti: ${cfg.missingKeys.join(', ')}. File .env presente: ${hasEnvFile ? 'sì' : 'no (' + envPath + ')'}`
    );
  }
}

function createTransporter() {
  const cfg = getSmtpConfig();
  return nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    auth: {
      user: cfg.user,
      pass: cfg.pass,
    },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  });
}

function getAppBaseUrl(): string {
  return (process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, '');
}

function buildEmailLayout(title: string, badgeLabel: string, bodyContentHtml: string): string {
  return `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background-color: #FAF7F2; padding: 32px 16px; color: #1F1D1A;">
      <div style="max-width: 560px; margin: 0 auto; background-color: #FFFFFF; border: 1px solid #E8E2D8; border-radius: 12px; overflow: hidden;">
        <div style="background-color: #143628; padding: 24px 28px; color: #FAF7F2;">
          <p style="margin: 0 0 6px 0; font-size: 12px; letter-spacing: 0.08em; text-transform: uppercase; color: #E8C988;">${escapeHtml(badgeLabel)}</p>
          <h1 style="margin: 0; font-family: Georgia, serif; font-size: 24px; line-height: 1.25; font-weight: 600; color: #FFFFFF;">${escapeHtml(title)}</h1>
        </div>
        <div style="padding: 28px; font-size: 15px; line-height: 1.65; color: #2D2926;">
          ${bodyContentHtml}
        </div>
        <div style="padding: 18px 28px; background-color: #FBF9F5; border-top: 1px solid #E8E2D8; font-size: 12px; color: #6E665D;">
          Babbo Segreto — Messaggio automatico di notifica evento
        </div>
      </div>
    </div>
  `;
}

export interface SendEventEmailParams {
  eventId: string;
  eventCode: string;
  eventTitle: string;
  recipientName: string;
  recipientEmail: string;
  type: EmailType;
  masterKey?: string;
  pin?: string;
  budget?: string;
  exchangeDate?: string;
  declineUrl?: string;
}

export async function dispatchEventEmail(params: SendEventEmailParams): Promise<{
  id: string;
  status: 'sent' | 'preview' | 'failed';
  errorMessage: string | null;
}> {
  const baseUrl = getAppBaseUrl();
  const safeEventTitle = escapeHtml(params.eventTitle);
  const safeName = escapeHtml(params.recipientName);
  const safeCode = escapeHtml(params.eventCode);
  const safeBudget = params.budget ? escapeHtml(params.budget) : '';
  const safeDate = params.exchangeDate ? escapeHtml(params.exchangeDate) : '';

  let subject = '';
  let bodyHtml = '';
  let bodyText = '';

  switch (params.type) {
    case 'master_created': {
      const safeMasterKey = escapeHtml(params.masterKey || '');
      const masterLink = `${baseUrl}/?code=${encodeURIComponent(params.eventCode)}&role=master`;
      subject = `Evento creato: ${params.eventTitle} (${params.eventCode})`;
      bodyHtml = buildEmailLayout(
        params.eventTitle,
        'Pannello Master Attivo',
        `
          <p>Ciao <strong>${safeName}</strong>,</p>
          <p>Il tuo evento di Babbo Natale Segreto è pronto! Come <strong>Master</strong> puoi gestire il database dei partecipanti, impostare le esclusioni familiari, chiudere le iscrizioni e avviare l'estrazione.</p>
          <div style="background-color: #FBF9F5; border: 1px solid #E8E2D8; border-radius: 8px; padding: 16px; margin: 20px 0;">
            <p style="margin: 0 0 8px 0;"><strong>Codice Evento:</strong> <span style="font-family: monospace; font-size: 16px; color: #9E1B24;">${safeCode}</span></p>
            <p style="margin: 0;"><strong>Chiave Segreta Master:</strong> <span style="font-family: monospace; font-size: 16px; color: #143628;">${safeMasterKey}</span></p>
          </div>
          <p>Conserva questa chiave con cura per rientrare nella console di gestione in qualsiasi momento.</p>
          <p style="margin-top: 22px;"><a href="${escapeHtml(masterLink)}" style="display: inline-block; background-color: #9E1B24; color: #FFFFFF; text-decoration: none; padding: 11px 20px; border-radius: 8px; font-weight: 600;">Apri Console Master</a></p>
        `
      );
      bodyText = `Ciao ${params.recipientName},\n\nIl tuo evento "${params.eventTitle}" è stato creato!\nCodice Evento: ${params.eventCode}\nChiave Master: ${params.masterKey || ''}\nLink gestione: ${masterLink}`;
      break;
    }

    case 'invite': {
      const safePin = escapeHtml(params.pin || '');
      const revealLink = `${baseUrl}/?code=${encodeURIComponent(params.eventCode)}&tab=reveal`;
      const declineLink = params.declineUrl || '';
      subject = `Sei stato invitato a "${params.eventTitle}" — Babbo Segreto`;
      bodyHtml = buildEmailLayout(
        `Invito: ${params.eventTitle}`,
        'Invito dal Master',
        `
          <p>Ciao <strong>${safeName}</strong>,</p>
          <p>Sei stato aggiunto al gruppo di Babbo Natale Segreto <strong>${safeEventTitle}</strong>!</p>
          <div style="background-color: #FBF9F5; border: 1px solid #E8E2D8; border-radius: 8px; padding: 16px; margin: 20px 0;">
            <p style="margin: 0 0 8px 0;"><strong>Codice Evento:</strong> <span style="font-family: monospace; font-size: 16px; color: #9E1B24;">${safeCode}</span></p>
            <p style="margin: 0;"><strong>Il tuo PIN Segreto:</strong> <span style="font-family: monospace; font-size: 18px; font-weight: bold; color: #143628;">${safePin}</span></p>
          </div>
          ${safeBudget ? `<p><strong>Budget indicativo:</strong> ${safeBudget}</p>` : ''}
          ${safeDate ? `<p><strong>Data scambio regali:</strong> ${safeDate}</p>` : ''}
          <p>Non appena il Master chiuderà le iscrizioni e avvierà l'estrazione, riceverai un avviso automatico e potrai accedere a video con il tuo <strong>Nome</strong> e <strong>PIN Segreto</strong>.</p>
          <p style="margin-top: 22px;"><a href="${escapeHtml(revealLink)}" style="display: inline-block; background-color: #143628; color: #FFFFFF; text-decoration: none; padding: 11px 20px; border-radius: 8px; font-weight: 600;">Vai alla pagina evento</a></p>
          ${declineLink ? `<p style="margin-top: 22px; padding-top: 16px; border-top: 1px solid #E8E2D8; font-size: 13px; color: #6E665D;">Non desideri partecipare? <a href="${escapeHtml(declineLink)}" style="color: #9E1B24; font-weight: 600;">Rifiuta l'invito ed elimina la tua email</a>.</p>` : ''}
        `
      );
      bodyText = `Ciao ${params.recipientName},\nSei stato invitato a "${params.eventTitle}".\nCodice Evento: ${params.eventCode}\nIl tuo PIN Segreto: ${params.pin || ''}\nLink: ${revealLink}${declineLink ? `\n\nNon vuoi partecipare? Rifiuta l'invito ed elimina la tua email: ${declineLink}` : ''}`;
      break;
    }

    case 'joined': {
      const eventLink = `${baseUrl}/?code=${encodeURIComponent(params.eventCode)}&tab=reveal`;
      subject = `Iscrizione confermata: ${params.eventTitle}`;
      bodyHtml = buildEmailLayout(
        params.eventTitle,
        'Iscrizione Confermata',
        `
          <p>Ciao <strong>${safeName}</strong>,</p>
          <p>La tua iscrizione al gruppo <strong>${safeEventTitle}</strong> è confermata! Ricorda di conservare il PIN segreto che hai scelto durante la registrazione.</p>
          <div style="background-color: #FBF9F5; border: 1px solid #E8E2D8; border-radius: 8px; padding: 16px; margin: 20px 0;">
            <p style="margin: 0;"><strong>Codice Evento:</strong> <span style="font-family: monospace; font-size: 16px; color: #9E1B24;">${safeCode}</span></p>
          </div>
          <p>Ti invieremo un'email automatica appena il Master chiuderà le iscrizioni e lancerà l'estrazione.</p>
          <p style="margin-top: 22px;"><a href="${escapeHtml(eventLink)}" style="display: inline-block; background-color: #143628; color: #FFFFFF; text-decoration: none; padding: 11px 20px; border-radius: 8px; font-weight: 600;">Apri Evento</a></p>
        `
      );
      bodyText = `Ciao ${params.recipientName},\nIscrizione confermata per "${params.eventTitle}" (${params.eventCode}). Attendi l'avviso dell'estrazione!`;
      break;
    }

    case 'group_closed': {
      subject = `Iscrizioni chiuse per "${params.eventTitle}" — Estrazione imminente`;
      bodyHtml = buildEmailLayout(
        params.eventTitle,
        'Gruppo Chiuso',
        `
          <p>Ciao <strong>${safeName}</strong>,</p>
          <p>Il Master ha chiuso ufficialmente le iscrizioni per <strong>${safeEventTitle}</strong> (codice <span style="font-family: monospace;">${safeCode}</span>). Nessun altro può più aggiungersi.</p>
          <p>A brevissimo il Master darà il via all'estrazione segreta: preparati a scoprire a chi dovrai fare il regalo!</p>
        `
      );
      bodyText = `Ciao ${params.recipientName},\nIl Master ha chiuso le iscrizioni per "${params.eventTitle}" (${params.eventCode}). L'estrazione sta per iniziare!`;
      break;
    }

    case 'draw_ready': {
      const revealLink = `${baseUrl}/?code=${encodeURIComponent(params.eventCode)}&tab=reveal`;
      subject = `Estrazione completata! Scopri il tuo Babbo Segreto — ${params.eventTitle}`;
      bodyHtml = buildEmailLayout(
        `L'estrazione è pronta!`,
        params.eventTitle,
        `
          <p>Ciao <strong>${safeName}</strong>,</p>
          <p>Il Master ha avviato l'estrazione di <strong>${safeEventTitle}</strong>! I bigliettini sono stati mescolati rispettando tutte le esclusioni familiari.</p>
          <div style="background-color: #FBF9F5; border: 1px solid #E8E2D8; border-radius: 8px; padding: 16px; margin: 20px 0;">
            <p style="margin: 0 0 6px 0;"><strong>Codice Evento:</strong> <span style="font-family: monospace; font-size: 16px; color: #9E1B24;">${safeCode}</span></p>
            <p style="margin: 0;"><strong>Il tuo Nome:</strong> ${safeName}</p>
            ${safeBudget ? `<p style="margin: 6px 0 0 0;"><strong>Budget:</strong> ${safeBudget}</p>` : ''}
            ${safeDate ? `<p style="margin: 6px 0 0 0;"><strong>Scambio regali:</strong> ${safeDate}</p>` : ''}
          </div>
          <p>Accedi ora inserendo il tuo <strong>Nome</strong> e il tuo <strong>PIN Segreto</strong> per svelare a video la persona fortunata.</p>
          <p style="margin-top: 22px;"><a href="${escapeHtml(revealLink)}" style="display: inline-block; background-color: #9E1B24; color: #FFFFFF; text-decoration: none; padding: 12px 22px; border-radius: 8px; font-weight: 600;">Scopri il tuo abbinamento</a></p>
        `
      );
      bodyText = `Ciao ${params.recipientName},\nL'estrazione per "${params.eventTitle}" (${params.eventCode}) è completata! Vai su ${revealLink} e inserisci il tuo Nome e PIN Segreto per scoprire il risultato.`;
      break;
    }

    case 'pin_reset': {
      const safePin = escapeHtml(params.pin || '');
      const revealLink = `${baseUrl}/?code=${encodeURIComponent(params.eventCode)}&tab=reveal`;
      subject = `Nuovo PIN Segreto per "${params.eventTitle}"`;
      bodyHtml = buildEmailLayout(
        params.eventTitle,
        'Aggiornamento PIN Segreto',
        `
          <p>Ciao <strong>${safeName}</strong>,</p>
          <p>Il Master ha rigenerato il tuo PIN segreto per accedere all'evento <strong>${safeEventTitle}</strong>.</p>
          <div style="background-color: #FBF9F5; border: 1px solid #E8E2D8; border-radius: 8px; padding: 16px; margin: 20px 0;">
            <p style="margin: 0 0 8px 0;"><strong>Codice Evento:</strong> <span style="font-family: monospace; font-size: 16px; color: #9E1B24;">${safeCode}</span></p>
            <p style="margin: 0;"><strong>Nuovo PIN Segreto:</strong> <span style="font-family: monospace; font-size: 18px; font-weight: bold; color: #143628;">${safePin}</span></p>
          </div>
          <p style="margin-top: 22px;"><a href="${escapeHtml(revealLink)}" style="display: inline-block; background-color: #143628; color: #FFFFFF; text-decoration: none; padding: 11px 20px; border-radius: 8px; font-weight: 600;">Accedi con il nuovo PIN</a></p>
        `
      );
      bodyText = `Ciao ${params.recipientName},\nNuovo PIN segreto per "${params.eventTitle}" (${params.eventCode}): ${params.pin || ''}\nAccedi su ${revealLink}`;
      break;
    }

    case 'reminder': {
      const revealLink = `${baseUrl}/?code=${encodeURIComponent(params.eventCode)}&tab=reveal`;
      subject = `Promemoria Babbo Segreto — ${params.eventTitle}`;
      bodyHtml = buildEmailLayout(
        params.eventTitle,
        'Promemoria dal Master',
        `
          <p>Ciao <strong>${safeName}</strong>,</p>
          <p>Un piccolo promemoria natalizio dal Master per l'evento <strong>${safeEventTitle}</strong> (codice <span style="font-family: monospace;">${safeCode}</span>).</p>
          <p>Accedi con il tuo <strong>Nome</strong> e il tuo <strong>PIN Segreto</strong> per controllare lo stato dell'evento o scoprire il tuo abbinamento.</p>
          <p style="margin-top: 22px;"><a href="${escapeHtml(revealLink)}" style="display: inline-block; background-color: #9E1B24; color: #FFFFFF; text-decoration: none; padding: 11px 20px; border-radius: 8px; font-weight: 600;">Apri Babbo Segreto</a></p>
        `
      );
      bodyText = `Ciao ${params.recipientName},\nPromemoria per "${params.eventTitle}" (${params.eventCode}): ${revealLink}`;
      break;
    }
  }

  const cfg = getSmtpConfig();
  let status: 'sent' | 'preview' | 'failed' = 'preview';
  let errorMessage: string | null = null;

  if (cfg.configured) {
    try {
      const transporter = createTransporter();
      await transporter.sendMail({
        from: cfg.from,
        to: params.recipientEmail,
        subject,
        text: bodyText,
        html: bodyHtml,
      });
      status = 'sent';
      console.log(`[SMTP] Email "${params.type}" inviata a ${params.recipientEmail}`);
    } catch (err: unknown) {
      status = 'failed';
      errorMessage = err instanceof Error ? err.message : 'Errore invio SMTP';
      console.error(`[SMTP] Errore invio "${params.type}" a ${params.recipientEmail}:`, errorMessage);
    }
  }

  const logId = crypto.randomUUID();
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO email_logs (id, event_id, recipient_name, recipient_email, type, subject, body_html, body_text, status, error_message, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    logId,
    params.eventId,
    params.recipientName,
    params.recipientEmail,
    params.type,
    subject,
    ['invite', 'pin_reset'].includes(params.type)
      ? '<p>Contenuto riservato: credenziali personali non conservate nei log.</p>'
      : bodyHtml,
    ['invite', 'pin_reset'].includes(params.type)
      ? 'Contenuto riservato: credenziali personali non conservate nei log.'
      : bodyText,
    status,
    errorMessage,
    now
  );

  return { id: logId, status, errorMessage };
}

export async function sendSmtpTestEmail(params: {
  eventId: string;
  eventCode: string;
  eventTitle: string;
  recipientName: string;
  recipientEmail: string;
}): Promise<{ ok: boolean; status: 'sent' | 'preview' | 'failed'; errorMessage: string | null }> {
  const cfg = getSmtpConfig();
  if (!cfg.configured) {
    return {
      ok: false,
      status: 'preview',
      errorMessage: `Configurazione SMTP incompleta. Mancano le variabili: ${cfg.missingKeys.join(', ')}.`,
    };
  }

  try {
    const transporter = createTransporter();
    await transporter.verify();
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Connessione SMTP fallita.';
    console.error('[SMTP] Verifica connessione fallita:', msg);
    return {
      ok: false,
      status: 'failed',
      errorMessage: `Connessione al server SMTP fallita: ${msg}`,
    };
  }

  const res = await dispatchEventEmail({
    eventId: params.eventId,
    eventCode: params.eventCode,
    eventTitle: params.eventTitle,
    recipientName: params.recipientName,
    recipientEmail: params.recipientEmail,
    type: 'reminder',
  });

  return {
    ok: res.status === 'sent',
    status: res.status,
    errorMessage: res.errorMessage,
  };
}
