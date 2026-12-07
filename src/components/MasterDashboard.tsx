import React, { useMemo, useState } from 'react';
import {
  Users,
  ShieldBan,
  Shuffle,
  Mail,
  KeyRound,
  Plus,
  Search,
  Copy,
  Check,
  Trash2,
  Edit3,
  Lock,
  Unlock,
  Send,
  AlertTriangle,
  CheckCircle2,
  X,
  Eye,
  LogOut,
} from 'lucide-react';
import { api } from '../lib/api';
import type { EmailLogRecord, MasterDashboardData, ParticipantRecord } from '../types';

type MasterTab = 'members' | 'exclusions' | 'draw' | 'emails';

interface MasterDashboardProps {
  data: MasterDashboardData;
  masterToken: string;
  justCreatedMasterKey?: string | null;
  onUpdateData: (data: MasterDashboardData) => void;
  onDismissBanner: () => void;
  onOpenRevealForEvent: (code: string) => void;
  onLogout: () => void;
}

const EMAIL_TYPE_LABELS: Record<EmailLogRecord['type'], string> = {
  master_created: 'Creazione Master',
  invite: 'Invito Partecipante',
  joined: 'Iscrizione Confermata',
  group_closed: 'Gruppo Chiuso',
  draw_ready: 'Estrazione Pronta',
  pin_reset: 'Reset PIN',
  reminder: 'Promemoria',
};

export const MasterDashboard: React.FC<MasterDashboardProps> = ({
  data,
  masterToken,
  justCreatedMasterKey,
  onUpdateData,
  onDismissBanner,
  onOpenRevealForEvent,
  onLogout,
}) => {
  const { event, participants, exclusions, feasibility, emailLogs, smtpStatus } = data;

  const [activeTab, setActiveTab] = useState<MasterTab>('members');
  const [actionLoading, setActionLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState<'code' | 'link' | 'master' | null>(null);

  // Member database filter/search & add/edit state
  const [searchQuery, setSearchQuery] = useState('');
  const [familyFilter, setFamilyFilter] = useState('all');
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newFamily, setNewFamily] = useState('');
  const [newWishlist, setNewWishlist] = useState('');

  const [editingMember, setEditingMember] = useState<ParticipantRecord | null>(null);
  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editFamily, setEditFamily] = useState('');
  const [editWishlist, setEditWishlist] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Exclusions builder state
  const [exGiverId, setExGiverId] = useState('');
  const [exBlockedId, setExBlockedId] = useState('');
  const [exMutual, setExMutual] = useState(true);

  // Email preview modal
  const [previewEmail, setPreviewEmail] = useState<EmailLogRecord | null>(null);

  const participantMap = useMemo(() => {
    const map = new Map<string, ParticipantRecord>();
    participants.forEach((p) => map.set(p.id, p));
    return map;
  }, [participants]);

  const uniqueFamilies = useMemo(() => {
    const set = new Set<string>();
    participants.forEach((p) => {
      if (p.familyGroup.trim()) set.add(p.familyGroup.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [participants]);

  const filteredParticipants = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return participants.filter((p) => {
      if (familyFilter !== 'all') {
        if (familyFilter === '__none__') {
          if (p.familyGroup.trim()) return false;
        } else if (p.familyGroup.trim() !== familyFilter) {
          return false;
        }
      }
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.email.toLowerCase().includes(q) ||
        p.familyGroup.toLowerCase().includes(q) ||
        p.wishlist.toLowerCase().includes(q)
      );
    });
  }, [participants, searchQuery, familyFilter]);

  const automaticFamilyPairs = useMemo(() => {
    if (!event.autoExcludeFamilies) return [];
    const pairs: Array<{ a: ParticipantRecord; b: ParticipantRecord; family: string }> = [];
    for (let i = 0; i < participants.length; i++) {
      const fA = participants[i].familyGroup.trim().toLowerCase();
      if (!fA) continue;
      for (let j = i + 1; j < participants.length; j++) {
        const fB = participants[j].familyGroup.trim().toLowerCase();
        if (fA === fB) {
          pairs.push({
            a: participants[i],
            b: participants[j],
            family: participants[i].familyGroup.trim(),
          });
        }
      }
    }
    return pairs;
  }, [participants, event.autoExcludeFamilies]);

  const copyToClipboard = async (text: string, which: 'code' | 'link' | 'master') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(which);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      setFeedback({ kind: 'error', text: 'Copia negli appunti non disponibile in questo browser.' });
    }
  };

  const joinShareUrl = `${window.location.origin}/?code=${encodeURIComponent(event.code)}&tab=join`;

  const handleAddParticipant = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setActionLoading(true);
    try {
      const res = await api.addParticipant(event.code, masterToken, {
        name: newName,
        email: newEmail,
        familyGroup: newFamily,
        wishlist: newWishlist,
      });
      onUpdateData(res.dashboard);
      setFeedback({ kind: 'success', text: res.message });
      setNewName('');
      setNewEmail('');
      setNewFamily('');
      setNewWishlist('');
      setShowAddForm(false);
    } catch (err: unknown) {
      setFeedback({ kind: 'error', text: err instanceof Error ? err.message : 'Errore aggiunta membro.' });
    } finally {
      setActionLoading(false);
    }
  };

  const startEditMember = (member: ParticipantRecord) => {
    setEditingMember(member);
    setEditName(member.name);
    setEditEmail(member.email);
    setEditFamily(member.familyGroup);
    setEditWishlist(member.wishlist);
  };

  const handleSaveMemberEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMember) return;
    setFeedback(null);
    setActionLoading(true);
    try {
      const updated = await api.updateParticipant(event.code, masterToken, editingMember.id, {
        name: editName,
        email: editEmail,
        familyGroup: editFamily,
        wishlist: editWishlist,
      });
      onUpdateData(updated);
      setEditingMember(null);
      setFeedback({ kind: 'success', text: 'Scheda partecipante aggiornata nel database.' });
    } catch (err: unknown) {
      setFeedback({ kind: 'error', text: err instanceof Error ? err.message : 'Errore modifica membro.' });
    } finally {
      setActionLoading(false);
    }
  };

  const handleDeleteEvent = async () => {
    const confirmed = window.confirm(
      `ATTENZIONE: vuoi eliminare definitivamente l’evento ${event.code}, tutti i partecipanti, gli abbinamenti e i log email? L’operazione non è reversibile.`
    );
    if (!confirmed) return;

    setFeedback(null);
    setActionLoading(true);
    try {
      await api.deleteEvent(event.code, masterToken);
      onLogout();
    } catch (err: unknown) {
      setFeedback({ kind: 'error', text: err instanceof Error ? err.message : 'Errore durante la cancellazione dell’evento.' });
      setActionLoading(false);
    }
  };

  const handleDeleteMember = async (id: string) => {
    setFeedback(null);
    setActionLoading(true);
    try {
      const updated = await api.deleteParticipant(event.code, masterToken, id);
      onUpdateData(updated);
      setConfirmDeleteId(null);
      setFeedback({ kind: 'success', text: 'Partecipante rimosso dal database.' });
    } catch (err: unknown) {
      setFeedback({ kind: 'error', text: err instanceof Error ? err.message : 'Errore rimozione.' });
    } finally {
      setActionLoading(false);
    }
  };

  const handleResetPin = async (member: ParticipantRecord) => {
    const confirmed = window.confirm(
      `Inviare un nuovo PIN a ${member.name}? Il PIN attuale verrà sostituito solo dopo l'invio riuscito e sarà visibile esclusivamente al partecipante.`
    );
    if (!confirmed) return;

    setFeedback(null);
    setActionLoading(true);
    try {
      const res = await api.resetParticipantPin(event.code, masterToken, member.id);
      onUpdateData(res.dashboard);
      setFeedback({ kind: 'success', text: res.message });
    } catch (err: unknown) {
      setFeedback({ kind: 'error', text: err instanceof Error ? err.message : 'Errore durante l’invio del nuovo PIN.' });
    } finally {
      setActionLoading(false);
    }
  };

  const handleSendReminder = async (member: ParticipantRecord) => {
    setFeedback(null);
    setActionLoading(true);
    try {
      const updated = await api.remindParticipant(event.code, masterToken, member.id);
      onUpdateData(updated);
      const latestEmail = updated.emailLogs[0];
      if (latestEmail?.status === 'failed') {
        setFeedback({
          kind: 'error',
          text: `Invio promemoria a ${member.name} fallito: ${latestEmail.errorMessage || 'errore SMTP'}.`,
        });
      } else {
        setFeedback({
          kind: 'success',
          text:
            latestEmail?.status === 'sent'
              ? `Email di promemoria inviata a ${member.name} via SMTP.`
              : `Promemoria per ${member.name} registrato in Anteprima Locale (SMTP non configurato).`,
        });
      }
    } catch (err: unknown) {
      setFeedback({ kind: 'error', text: err instanceof Error ? err.message : 'Errore invio email.' });
    } finally {
      setActionLoading(false);
    }
  };

  const handleToggleAutoFamily = async () => {
    setFeedback(null);
    setActionLoading(true);
    try {
      const updated = await api.updateSettings(event.code, masterToken, {
        autoExcludeFamilies: !event.autoExcludeFamilies,
      });
      onUpdateData(updated);
    } catch (err: unknown) {
      setFeedback({ kind: 'error', text: err instanceof Error ? err.message : 'Errore aggiornamento regole.' });
    } finally {
      setActionLoading(false);
    }
  };

  const handleAddExclusion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!exGiverId || !exBlockedId) return;
    setFeedback(null);
    setActionLoading(true);
    try {
      const updated = await api.addExclusion(event.code, masterToken, {
        giverId: exGiverId,
        blockedId: exBlockedId,
        mutual: exMutual,
      });
      onUpdateData(updated);
      setExGiverId('');
      setExBlockedId('');
      setFeedback({ kind: 'success', text: 'Regola di esclusione salvata.' });
    } catch (err: unknown) {
      setFeedback({ kind: 'error', text: err instanceof Error ? err.message : 'Errore aggiunta esclusione.' });
    } finally {
      setActionLoading(false);
    }
  };

  const handleDeleteExclusion = async (exclusionId: string) => {
    setFeedback(null);
    setActionLoading(true);
    try {
      const updated = await api.deleteExclusion(event.code, masterToken, exclusionId);
      onUpdateData(updated);
    } catch (err: unknown) {
      setFeedback({ kind: 'error', text: err instanceof Error ? err.message : 'Errore rimozione esclusione.' });
    } finally {
      setActionLoading(false);
    }
  };

  const handleCloseGroup = async () => {
    setFeedback(null);
    setActionLoading(true);
    try {
      const updated = await api.closeGroup(event.code, masterToken);
      onUpdateData(updated);
      setFeedback({
        kind: 'success',
        text: 'Gruppo chiuso alle iscrizioni! Avviso email automatico inviato ai partecipanti. Ora puoi dare il via all’estrazione.',
      });
    } catch (err: unknown) {
      setFeedback({ kind: 'error', text: err instanceof Error ? err.message : 'Errore chiusura gruppo.' });
    } finally {
      setActionLoading(false);
    }
  };

  const handleTestSmtp = async () => {
    setFeedback(null);
    setActionLoading(true);
    try {
      const res = await api.testEmail(event.code, masterToken);
      onUpdateData(res.dashboard);
      if (res.ok) {
        setFeedback({
          kind: 'success',
          text: `Email di test inviata con successo a ${event.masterName || event.code} via SMTP!`,
        });
      } else {
        setFeedback({
          kind: 'error',
          text: res.errorMessage || 'Invio email di test non riuscito.',
        });
      }
    } catch (err: unknown) {
      setFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Errore durante il test SMTP.',
      });
    } finally {
      setActionLoading(false);
    }
  };

  const handleReopenGroup = async () => {
    setFeedback(null);
    setActionLoading(true);
    try {
      const updated = await api.reopenGroup(event.code, masterToken);
      onUpdateData(updated);
      setFeedback({ kind: 'success', text: 'Iscrizioni riaperte dal Master.' });
    } catch (err: unknown) {
      setFeedback({ kind: 'error', text: err instanceof Error ? err.message : 'Errore riapertura gruppo.' });
    } finally {
      setActionLoading(false);
    }
  };

  const handleTriggerDraw = async () => {
    setFeedback(null);
    setActionLoading(true);
    try {
      const updated = await api.triggerDraw(event.code, masterToken);
      onUpdateData(updated);
      const failedCount = updated.emailLogs.filter((l) => l.type === 'draw_ready' && l.status === 'failed').length;
      const sentCount = updated.emailLogs.filter((l) => l.type === 'draw_ready' && l.status === 'sent').length;
      if (failedCount > 0) {
        const firstErr = updated.emailLogs.find((l) => l.type === 'draw_ready' && l.status === 'failed')?.errorMessage;
        setFeedback({
          kind: 'error',
          text: `Estrazione completata, ma ${failedCount} email non sono partite: ${firstErr || 'verifica Notifiche Email'}.`,
        });
      } else if (sentCount > 0) {
        setFeedback({
          kind: 'success',
          text: `Estrazione completata! ${sentCount} email inviate automaticamente ai partecipanti.`,
        });
      } else {
        setFeedback({
          kind: 'success',
          text: 'Estrazione completata! Le notifiche sono state registrate in Anteprima Locale (SMTP non configurato).',
        });
      }
    } catch (err: unknown) {
      setFeedback({ kind: 'error', text: err instanceof Error ? err.message : 'Errore durante l’estrazione.' });
    } finally {
      setActionLoading(false);
    }
  };

  const handleRemindAll = async () => {
    setFeedback(null);
    setActionLoading(true);
    try {
      const res = await api.remindAll(event.code, masterToken);
      onUpdateData(res.dashboard);
      setFeedback({
        kind: 'success',
        text: `Notifiche email inviate a ${res.notifiedCount} partecipanti.`,
      });
    } catch (err: unknown) {
      setFeedback({ kind: 'error', text: err instanceof Error ? err.message : 'Errore invio promemoria.' });
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* One-time Master Key & Demo helper banner */}
      {justCreatedMasterKey && (
        <div className="p-5 sm:p-6 rounded-2xl bg-[#143628] text-[#FAF7F2] border border-[#1E4D3A] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-[#E8C988]">
              Credenziali Master · Salva questa chiave per tornare in futuro
            </p>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
              <span>
                Codice Evento:{' '}
                <strong className="font-mono text-white">{event.code}</strong>
              </span>
              <span>
                Chiave Master:{' '}
                <strong className="font-mono text-[#E8C988]">{justCreatedMasterKey}</strong>
              </span>
            </div>

          </div>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => copyToClipboard(justCreatedMasterKey, 'master')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-white/10 hover:bg-white/20 text-white rounded-lg cursor-pointer"
            >
              {copiedKey === 'master' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedKey === 'master' ? 'Copiata!' : 'Copia Chiave'}</span>
            </button>
            <button
              type="button"
              onClick={onDismissBanner}
              aria-label="Chiudi avviso credenziali"
              className="p-2 text-white/75 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Top Master Console Header */}
      <div className="bg-white border border-[#E8E2D8] rounded-2xl p-6 sm:p-8">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#5C554C] mb-2">
              <span>Console Master</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono font-semibold text-[#143628]">{event.code}</span>
              <span aria-hidden="true">·</span>
              <span>
                {event.status === 'open' && 'Stato: Iscrizioni Aperte'}
                {event.status === 'closed' && 'Stato: Gruppo Chiuso (Pronto per estrazione)'}
                {event.status === 'drawn' && 'Stato: Estrazione Completata'}
              </span>
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#143628]">
              {event.title}
            </h2>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-2 text-sm text-[#5C554C] tabular-nums">
              <span>{participants.length} partecipanti</span>
              {event.budget && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Budget: {event.budget}</span>
                </>
              )}
              {event.exchangeDate && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Scambio: {event.exchangeDate}</span>
                </>
              )}
              {event.status === 'drawn' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    Biglietti aperti: {event.revealedCount}/{event.participantCount}
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Share & Lifecycle Action Buttons */}
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => copyToClipboard(joinShareUrl, 'link')}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[#143628] bg-[#FBF9F5] border border-[#D8CFC2] hover:border-[#143628] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copiedKey === 'link' ? <Check className="w-4 h-4 text-[#16A34A]" /> : <Copy className="w-4 h-4" />}
              <span>{copiedKey === 'link' ? 'Link invito copiato' : 'Copia link invito'}</span>
            </button>

            {event.status === 'open' && (
              <button
                type="button"
                onClick={handleCloseGroup}
                disabled={actionLoading}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#143628] hover:bg-[#0E271D] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                <Lock className="w-4 h-4" aria-hidden="true" />
                <span>Chiudi gruppo</span>
              </button>
            )}

            {event.status === 'closed' && (
              <button
                type="button"
                onClick={handleTriggerDraw}
                disabled={actionLoading || !feasibility.feasible}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#9E1B24] hover:bg-[#7D141C] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                <Shuffle className="w-4 h-4" aria-hidden="true" />
                <span>Avvia estrazione</span>
              </button>
            )}

            {event.status === 'drawn' && (
              <button
                type="button"
                onClick={() => onOpenRevealForEvent(event.code)}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#9E1B24] hover:bg-[#7D141C] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Eye className="w-4 h-4" aria-hidden="true" />
                <span>Apri schermata estratto</span>
              </button>
            )}

            <button
              type="button"
              onClick={onLogout}
              title="Esci dalla Console Master"
              className="inline-flex items-center gap-1.5 px-3 py-2.5 text-sm font-medium text-[#5C554C] hover:text-[#1F1D1A] rounded-lg cursor-pointer"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              <span className="hidden sm:inline">Esci</span>
            </button>
          </div>
        </div>

        {/* Navigation Sub-tabs */}
        <div className="mt-7 pt-5 border-t border-[#E8E2D8] flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('members')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'members'
                ? 'bg-[#143628] text-white'
                : 'text-[#5C554C] hover:text-[#1F1D1A] bg-[#FBF9F5]'
            }`}
          >
            <Users className="w-4 h-4" aria-hidden="true" />
            <span className="tabular-nums">Database Membri ({participants.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('exclusions')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'exclusions'
                ? 'bg-[#143628] text-white'
                : 'text-[#5C554C] hover:text-[#1F1D1A] bg-[#FBF9F5]'
            }`}
          >
            <ShieldBan className="w-4 h-4" aria-hidden="true" />
            <span className="tabular-nums">Esclusioni ({feasibility.blockedPairsCount})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('draw')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'draw'
                ? 'bg-[#143628] text-white'
                : 'text-[#5C554C] hover:text-[#1F1D1A] bg-[#FBF9F5]'
            }`}
          >
            <Shuffle className="w-4 h-4" aria-hidden="true" />
            <span>Chiusura & Estrazione</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('emails')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'emails'
                ? 'bg-[#143628] text-white'
                : 'text-[#5C554C] hover:text-[#1F1D1A] bg-[#FBF9F5]'
            }`}
          >
            <Mail className="w-4 h-4" aria-hidden="true" />
            <span className="tabular-nums">Notifiche Email ({emailLogs.length})</span>
          </button>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          role={feedback.kind === 'error' ? 'alert' : 'status'}
          className={`p-4 rounded-xl border flex items-center justify-between gap-4 text-sm ${
            feedback.kind === 'success'
              ? 'bg-[#F2FBF5] border-[#BBF7D0] text-[#143628]'
              : 'bg-[#FDF2F2] border-[#F5C2C7] text-[#9E1B24]'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {feedback.kind === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-[#9E1B24] shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Chiudi notifica"
            className="p-1 opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* TAB 1: MEMBER DATABASE */}
      {activeTab === 'members' && (
        <div className="bg-white border border-[#E8E2D8] rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="font-display text-xl font-bold text-[#143628]">
                Database Partecipanti
              </h3>
              <p className="text-sm text-[#5C554C] mt-0.5">
                Gestisci membri iscritti o invitati, aggiorna gruppi familiari e idee regalo. I PIN restano riservati ai partecipanti.
              </p>
            </div>
            {event.status !== 'drawn' && (
              <button
                type="button"
                onClick={() => setShowAddForm((v) => !v)}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#9E1B24] hover:bg-[#7D141C] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>{showAddForm ? 'Chiudi modulo' : 'Invita / Aggiungi membro'}</span>
              </button>
            )}
          </div>

          {/* Add / Invite Participant Form */}
          {showAddForm && event.status !== 'drawn' && (
            <form
              onSubmit={handleAddParticipant}
              className="p-5 sm:p-6 rounded-xl bg-[#FBF9F5] border border-[#E8E2D8] space-y-4"
            >
              <h4 className="font-semibold text-sm text-[#143628]">
                Aggiungi e invia invito automatico via email
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="add-name" className="block text-xs font-medium text-[#1F1D1A] mb-1">
                    Nome e Cognome *
                  </label>
                  <input
                    id="add-name"
                    type="text"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="es. Zia Carla"
                    className="w-full px-3 py-2 text-sm bg-white border border-[#D8CFC2] rounded-lg focus:outline-none focus:border-[#143628]"
                    required
                  />
                </div>
                <div>
                  <label htmlFor="add-email" className="block text-xs font-medium text-[#1F1D1A] mb-1">
                    Email *
                  </label>
                  <input
                    id="add-email"
                    type="email"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder="es. carla@esempio.it"
                    className="w-full px-3 py-2 text-sm bg-white border border-[#D8CFC2] rounded-lg focus:outline-none focus:border-[#143628]"
                    required
                  />
                </div>
                <div>
                  <label htmlFor="add-family" className="block text-xs font-medium text-[#1F1D1A] mb-1">
                    Famiglia / Gruppo (opzionale)
                  </label>
                  <input
                    id="add-family"
                    type="text"
                    value={newFamily}
                    onChange={(e) => setNewFamily(e.target.value)}
                    placeholder="es. Famiglia Rossi"
                    list="family-suggestions"
                    className="w-full px-3 py-2 text-sm bg-white border border-[#D8CFC2] rounded-lg focus:outline-none focus:border-[#143628]"
                  />
                  <datalist id="family-suggestions">
                    {uniqueFamilies.map((f) => (
                      <option key={f} value={f} />
                    ))}
                  </datalist>
                </div>
                <div className="md:col-span-2">
                  <label htmlFor="add-wishlist" className="block text-xs font-medium text-[#1F1D1A] mb-1">
                    Idee regalo / Note (opzionale)
                  </label>
                  <input
                    id="add-wishlist"
                    type="text"
                    value={newWishlist}
                    onChange={(e) => setNewWishlist(e.target.value)}
                    placeholder="es. Piante grasse o libro di ricette"
                    className="w-full px-3 py-2 text-sm bg-white border border-[#D8CFC2] rounded-lg focus:outline-none focus:border-[#143628]"
                  />
                </div>
              </div>
              <div className="flex items-center justify-end gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="px-4 py-2 text-sm font-medium text-[#5C554C] hover:text-[#1F1D1A] cursor-pointer"
                >
                  Annulla
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="px-5 py-2 text-sm font-semibold text-white bg-[#143628] hover:bg-[#0E271D] rounded-lg cursor-pointer disabled:opacity-50"
                >
                  Salva e invia invito
                </button>
              </div>
            </form>
          )}

          {/* Edit Member Inline Modal/Panel */}
          {editingMember && (
            <form
              onSubmit={handleSaveMemberEdit}
              className="p-5 sm:p-6 rounded-xl bg-[#FBF9F5] border border-[#143628]/30 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h4 className="font-semibold text-sm text-[#143628]">
                  Modifica membro: {editingMember.name}
                </h4>
                <button
                  type="button"
                  onClick={() => setEditingMember(null)}
                  className="p-1 text-[#5C554C] hover:text-[#1F1D1A] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#1F1D1A] mb-1">Nome</label>
                  <input
                    type="text"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#D8CFC2] rounded-lg"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1F1D1A] mb-1">Email</label>
                  <input
                    type="email"
                    value={editEmail}
                    onChange={(e) => setEditEmail(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#D8CFC2] rounded-lg"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1F1D1A] mb-1">Famiglia / Gruppo</label>
                  <input
                    type="text"
                    value={editFamily}
                    onChange={(e) => setEditFamily(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#D8CFC2] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1F1D1A] mb-1">Idee regalo</label>
                  <input
                    type="text"
                    value={editWishlist}
                    onChange={(e) => setEditWishlist(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#D8CFC2] rounded-lg"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setEditingMember(null)}
                  className="px-4 py-2 text-sm text-[#5C554C] cursor-pointer"
                >
                  Annulla
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="px-5 py-2 text-sm font-semibold text-white bg-[#143628] rounded-lg cursor-pointer disabled:opacity-50"
                >
                  Salva modifiche
                </button>
              </div>
            </form>
          )}

          {/* Search & Family Filters */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-4 h-4 text-[#6E665D] absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cerca per nome, email o famiglia..."
                className="w-full pl-9 pr-3.5 py-2 text-sm bg-[#FBF9F5] border border-[#D8CFC2] rounded-lg focus:outline-none focus:border-[#143628]"
              />
            </div>

            {uniqueFamilies.length > 0 && (
              <div className="flex flex-wrap items-center gap-1 p-1 bg-[#FBF9F5] border border-[#E8E2D8] rounded-lg">
                <button
                  type="button"
                  onClick={() => setFamilyFilter('all')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    familyFilter === 'all' ? 'bg-white text-[#143628] shadow-sm' : 'text-[#5C554C] hover:text-[#1F1D1A]'
                  }`}
                >
                  Tutti
                </button>
                {uniqueFamilies.map((fam) => (
                  <button
                    key={fam}
                    type="button"
                    onClick={() => setFamilyFilter(fam)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                      familyFilter === fam ? 'bg-white text-[#143628] shadow-sm' : 'text-[#5C554C] hover:text-[#1F1D1A]'
                    }`}
                  >
                    {fam}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Members Data Table */}
          {filteredParticipants.length === 0 ? (
            <div className="py-12 text-center border border-dashed border-[#D8CFC2] rounded-xl">
              <p className="text-sm font-medium text-[#1F1D1A]">
                {participants.length === 0
                  ? 'Nessun partecipante ancora nel database.'
                  : 'Nessun membro corrisponde ai filtri di ricerca.'}
              </p>
              <p className="text-xs text-[#5C554C] mt-1">
                {participants.length === 0
                  ? 'Invita i partecipanti dal pulsante qui sopra oppure condividi il Codice Evento.'
                  : 'Prova a cambiare la parola cercata o il filtro famiglia.'}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto border border-[#E8E2D8] rounded-xl">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#FBF9F5] border-b border-[#E8E2D8] text-xs font-semibold text-[#5C554C]">
                    <th className="py-3 px-4">Partecipante</th>
                    <th className="py-3 px-4">Email</th>
                    <th className="py-3 px-4">Famiglia / Gruppo</th>
                    <th className="py-3 px-4">Idee Regalo</th>
                    <th className="py-3 px-4">Stato</th>
                    <th className="py-3 px-4 text-right">Azioni</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8E2D8] text-sm">
                  {filteredParticipants.map((member) => (
                    <tr key={member.id} className="hover:bg-[#FBF9F5]/60 transition-colors">
                      <td className="py-3 px-4 font-medium text-[#1F1D1A]">
                        <div>{member.name}</div>
                        <div className="text-xs text-[#6E665D] font-normal">
                          {member.isMaster
                            ? 'Master'
                            : member.source === 'self'
                            ? 'Iscritto autonomamente'
                            : 'Invitato dal Master'}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-[#5C554C]">{member.email}</td>
                      <td className="py-3 px-4 text-[#1F1D1A]">
                        {member.familyGroup ? member.familyGroup : <span className="text-[#8C847A]">—</span>}
                      </td>
                      <td className="py-3 px-4 text-[#5C554C] max-w-[220px] truncate" title={member.wishlist}>
                        {member.wishlist ? member.wishlist : <span className="text-[#8C847A]">—</span>}
                      </td>
                      <td className="py-3 px-4 text-xs">
                        {event.status === 'drawn' ? (
                          member.hasRevealed ? (
                            <span className="text-[#16A34A] font-medium">Busta aperta</span>
                          ) : (
                            <span className="text-[#D97706] font-medium">Da aprire</span>
                          )
                        ) : (
                          <span className="text-[#5C554C]">Pronto</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => startEditMember(member)}
                            title="Modifica dati"
                            className="p-2 text-[#5C554C] hover:text-[#143628] rounded-md hover:bg-[#F3EFE8] cursor-pointer"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleResetPin(member)}
                            disabled={actionLoading}
                            title="Invia un nuovo PIN direttamente al partecipante (non visibile al Master)"
                            aria-label={`Invia un nuovo PIN a ${member.name}`}
                            className="p-2 text-[#5C554C] hover:text-[#143628] rounded-md hover:bg-[#F3EFE8] cursor-pointer disabled:opacity-50"
                          >
                            <KeyRound className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSendReminder(member)}
                            disabled={actionLoading}
                            title="Invia email di promemoria"
                            className="p-2 text-[#5C554C] hover:text-[#143628] rounded-md hover:bg-[#F3EFE8] cursor-pointer disabled:opacity-50"
                          >
                            <Send className="w-4 h-4" />
                          </button>
                          {event.status !== 'drawn' && (
                            confirmDeleteId === member.id ? (
                              <div className="flex items-center gap-1 ml-1">
                                <button
                                  type="button"
                                  onClick={() => handleDeleteMember(member.id)}
                                  className="px-2 py-1 text-xs font-semibold text-white bg-[#9E1B24] rounded cursor-pointer"
                                >
                                  Elimina
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-2 py-1 text-xs text-[#5C554C] cursor-pointer"
                                >
                                  No
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(member.id)}
                                title="Rimuovi partecipante"
                                className="p-2 text-[#5C554C] hover:text-[#9E1B24] rounded-md hover:bg-[#FDF2F2] cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: EXCLUSIONS MANAGER */}
      {activeTab === 'exclusions' && (
        <div className="bg-white border border-[#E8E2D8] rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h3 className="font-display text-xl font-bold text-[#143628]">
                Esclusioni Familiari & Coppie Vietate
              </h3>
              <p className="text-sm text-[#5C554C] mt-0.5">
                Nessuno può mai pescare se stesso. Qui decidi chi non deve farsi il regalo a vicenda.
              </p>
            </div>
          </div>

          {/* Mathematical Feasibility Status */}
          <div
            className={`p-4 rounded-xl border flex items-start gap-3 text-sm ${
              feasibility.feasible
                ? 'bg-[#F2FBF5] border-[#BBF7D0] text-[#143628]'
                : 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]'
            }`}
          >
            {feasibility.feasible ? (
              <CheckCircle2 className="w-5 h-5 text-[#16A34A] shrink-0 mt-0.5" aria-hidden="true" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-[#D97706] shrink-0 mt-0.5" aria-hidden="true" />
            )}
            <div>
              <p className="font-semibold">
                {feasibility.feasible
                  ? 'Sorteggio matematicamente valido'
                  : 'Attenzione: vincoli non ancora risolvibili'}
              </p>
              <p className="text-xs mt-0.5 opacity-90">
                {feasibility.feasible
                  ? `Tutte le ${feasibility.blockedPairsCount} direzioni di esclusione attive consentono un abbinamento segreto perfetto.`
                  : feasibility.reason}
              </p>
            </div>
          </div>

          {/* Auto-exclude same family toggle */}
          <div className="p-5 rounded-xl bg-[#FBF9F5] border border-[#E8E2D8] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h4 className="font-semibold text-sm text-[#1F1D1A]">
                Esclusione automatica per Famiglia / Gruppo
              </h4>
              <p className="text-xs text-[#5C554C] mt-1">
                Se attiva, chi condivide lo stesso nome nel campo &ldquo;Famiglia / Gruppo&rdquo; non si scambierà mai regali ({automaticFamilyPairs.length} coppie familiari rilevate).
              </p>
            </div>
            <button
              type="button"
              disabled={event.status === 'drawn' || actionLoading}
              onClick={handleToggleAutoFamily}
              className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
                event.autoExcludeFamilies
                  ? 'bg-[#143628] text-white'
                  : 'bg-white text-[#5C554C] border border-[#D8CFC2]'
              }`}
            >
              {event.autoExcludeFamilies ? 'Attiva (Clicca per disattivare)' : 'Disattivata (Clicca per attivare)'}
            </button>
          </div>

          {/* Manual exclusion builder */}
          {event.status !== 'drawn' && (
            <form
              onSubmit={handleAddExclusion}
              className="p-5 rounded-xl bg-[#FBF9F5] border border-[#E8E2D8] space-y-4"
            >
              <h4 className="font-semibold text-sm text-[#143628]">
                Aggiungi esclusione manuale tra partecipanti
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
                <div className="md:col-span-4">
                  <label htmlFor="ex-giver" className="block text-xs font-medium text-[#1F1D1A] mb-1">
                    Partecipante A
                  </label>
                  <select
                    id="ex-giver"
                    value={exGiverId}
                    onChange={(e) => setExGiverId(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#D8CFC2] rounded-lg"
                    required
                  >
                    <option value="">Seleziona persona...</option>
                    {participants.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} {p.familyGroup ? `(${p.familyGroup})` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-4">
                  <label htmlFor="ex-blocked" className="block text-xs font-medium text-[#1F1D1A] mb-1">
                    Non può pescare Partecipante B
                  </label>
                  <select
                    id="ex-blocked"
                    value={exBlockedId}
                    onChange={(e) => setExBlockedId(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#D8CFC2] rounded-lg"
                    required
                  >
                    <option value="">Seleziona persona...</option>
                    {participants
                      .filter((p) => p.id !== exGiverId)
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} {p.familyGroup ? `(${p.familyGroup})` : ''}
                        </option>
                      ))}
                  </select>
                </div>

                <div className="md:col-span-4 flex items-center justify-between gap-3">
                  <label className="inline-flex items-center gap-2 text-xs text-[#1F1D1A] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={exMutual}
                      onChange={(e) => setExMutual(e.target.checked)}
                      className="h-4 w-4 rounded border-[#D8CFC2] text-[#143628]"
                    />
                    <span>Reciproca (A ↔ B)</span>
                  </label>

                  <button
                    type="submit"
                    disabled={actionLoading || participants.length < 2}
                    className="px-4 py-2 text-sm font-semibold text-white bg-[#9E1B24] hover:bg-[#7D141C] rounded-lg whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    Aggiungi
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* Active Exclusions List */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div>
              <h4 className="text-sm font-semibold text-[#1F1D1A] mb-3">
                Esclusioni automatiche per famiglia ({automaticFamilyPairs.length})
              </h4>
              {automaticFamilyPairs.length === 0 ? (
                <p className="text-xs text-[#6E665D] p-4 rounded-xl border border-[#E8E2D8]">
                  {event.autoExcludeFamilies
                    ? 'Assegna lo stesso nome nel campo Famiglia/Gruppo a due o più membri per bloccarli automaticamente.'
                    : 'Esclusione automatica per famiglia disattivata.'}
                </p>
              ) : (
                <ul className="divide-y divide-[#E8E2D8] border border-[#E8E2D8] rounded-xl">
                  {automaticFamilyPairs.map((pair) => (
                    <li
                      key={`${pair.a.id}-${pair.b.id}`}
                      className="px-4 py-3 text-sm flex items-center justify-between gap-2"
                    >
                      <span>
                        <strong>{pair.a.name}</strong> ↔ <strong>{pair.b.name}</strong>
                      </span>
                      <span className="text-xs text-[#5C554C]">{pair.family}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div>
              <h4 className="text-sm font-semibold text-[#1F1D1A] mb-3">
                Esclusioni manuali ({exclusions.length})
              </h4>
              {exclusions.length === 0 ? (
                <p className="text-xs text-[#6E665D] p-4 rounded-xl border border-[#E8E2D8]">
                  Nessuna esclusione manuale aggiunta.
                </p>
              ) : (
                <ul className="divide-y divide-[#E8E2D8] border border-[#E8E2D8] rounded-xl">
                  {exclusions.map((ex) => {
                    const giver = participantMap.get(ex.giverId);
                    const blocked = participantMap.get(ex.blockedId);
                    return (
                      <li
                        key={ex.id}
                        className="px-4 py-3 text-sm flex items-center justify-between gap-3"
                      >
                        <span>
                          <strong>{giver?.name || '—'}</strong> → non pesca →{' '}
                          <strong>{blocked?.name || '—'}</strong>
                        </span>
                        {event.status !== 'drawn' && (
                          <button
                            type="button"
                            onClick={() => handleDeleteExclusion(ex.id)}
                            disabled={actionLoading}
                            className="text-xs font-medium text-[#9E1B24] hover:underline cursor-pointer"
                          >
                            Rimuovi
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: CLOSE GROUP & TRIGGER DRAW */}
      {activeTab === 'draw' && (
        <div className="bg-white border border-[#E8E2D8] rounded-2xl p-6 sm:p-8 space-y-6">
          <div>
            <h3 className="font-display text-xl font-bold text-[#143628]">
              Chiusura Iscrizioni & Via alle Estrazioni
            </h3>
            <p className="text-sm text-[#5C554C] mt-0.5">
              Per garantire equità, l’estrazione può essere avviata solo dal Master e solo dopo aver chiuso ufficialmente le iscrizioni del gruppo.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {/* Step 1 */}
            <div
              className={`p-5 rounded-xl border ${
                event.status === 'open'
                  ? 'border-[#143628] bg-[#FBF9F5]'
                  : 'border-[#E8E2D8] bg-white opacity-80'
              }`}
            >
              <p className="font-mono text-xs font-semibold text-[#9E1B24] mb-1">Fase 01</p>
              <h4 className="font-display text-lg font-bold text-[#143628] mb-2">
                Raccolta Partecipanti
              </h4>
              <p className="text-xs text-[#5C554C] leading-relaxed mb-4">
                I partecipanti possono unirsi col codice <span className="font-mono">{event.code}</span> oppure essere invitati da te. Attualmente: <strong className="tabular-nums">{participants.length} iscritti</strong>.
              </p>
              {event.status === 'open' ? (
                <p className="text-xs font-semibold text-[#16A34A]">In corso · Iscrizioni aperte</p>
              ) : (
                <p className="text-xs font-semibold text-[#5C554C]">Completata</p>
              )}
            </div>

            {/* Step 2 */}
            <div
              className={`p-5 rounded-xl border ${
                event.status === 'closed'
                  ? 'border-[#143628] bg-[#FBF9F5]'
                  : 'border-[#E8E2D8] bg-white'
              }`}
            >
              <p className="font-mono text-xs font-semibold text-[#9E1B24] mb-1">Fase 02</p>
              <h4 className="font-display text-lg font-bold text-[#143628] mb-2">
                Chiusura del Gruppo
              </h4>
              <p className="text-xs text-[#5C554C] leading-relaxed mb-4">
                Blocca definitivamente nuove registrazioni esterne e invia un’email automatica di avviso a tutti i membri.
              </p>
              {event.status === 'open' && (
                <button
                  type="button"
                  onClick={handleCloseGroup}
                  disabled={actionLoading}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#143628] hover:bg-[#0E271D] rounded-lg cursor-pointer disabled:opacity-50"
                >
                  <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Chiudi iscrizioni ora</span>
                </button>
              )}
              {event.status === 'closed' && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-[#16A34A]">Gruppo chiuso</p>
                  <button
                    type="button"
                    onClick={handleReopenGroup}
                    disabled={actionLoading}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5C554C] hover:text-[#1F1D1A] underline cursor-pointer"
                  >
                    <Unlock className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Riapri iscrizioni</span>
                  </button>
                </div>
              )}
              {event.status === 'drawn' && (
                <p className="text-xs font-semibold text-[#5C554C]">Completata</p>
              )}
            </div>

            {/* Step 3 */}
            <div
              className={`p-5 rounded-xl border ${
                event.status === 'drawn'
                  ? 'border-[#16A34A] bg-[#F2FBF5]'
                  : 'border-[#E8E2D8] bg-white'
              }`}
            >
              <p className="font-mono text-xs font-semibold text-[#9E1B24] mb-1">Fase 03</p>
              <h4 className="font-display text-lg font-bold text-[#143628] mb-2">
                Via all’Estrazione
              </h4>
              <p className="text-xs text-[#5C554C] leading-relaxed mb-4">
                Assegna segretamente ogni regalo rispettando tutte le esclusioni e invia l’email automatica di apertura busta.
              </p>

              {event.status === 'open' && (
                <p className="text-xs font-medium text-[#D97706]">
                  Chiudi prima il gruppo nella Fase 02 per sbloccare l’estrazione.
                </p>
              )}

              {event.status === 'closed' && (
                <div className="space-y-2">
                  {!feasibility.feasible && (
                    <p className="text-xs text-[#9E1B24]">{feasibility.reason}</p>
                  )}
                  <button
                    type="button"
                    onClick={handleTriggerDraw}
                    disabled={actionLoading || !feasibility.feasible}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#9E1B24] hover:bg-[#7D141C] rounded-lg cursor-pointer disabled:opacity-50"
                  >
                    <Shuffle className="w-4 h-4" aria-hidden="true" />
                    <span>{actionLoading ? 'Estrazione in corso...' : 'Dai il via all’estrazione!'}</span>
                  </button>
                </div>
              )}

              {event.status === 'drawn' && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-[#16A34A]">
                    Estrazione completata! ({event.revealedCount}/{event.participantCount} hanno già svelato)
                  </p>
                  <button
                    type="button"
                    onClick={() => onOpenRevealForEvent(event.code)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#9E1B24] hover:underline cursor-pointer"
                  >
                    Vai alla schermata PIN →
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: EMAIL NOTIFICATIONS & LOGS */}
      {activeTab === 'emails' && (
        <div className="bg-white border border-[#E8E2D8] rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h3 className="font-display text-xl font-bold text-[#143628]">
                Sistema Notifiche Email Automatiche
              </h3>
              <p className="text-sm text-[#5C554C] mt-0.5">
                Ogni creazione evento, invito, chiusura gruppo ed estrazione genera una notifica email automatica.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={handleTestSmtp}
                disabled={actionLoading}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[#143628] bg-[#FBF9F5] border border-[#D8CFC2] hover:border-[#143628] rounded-lg whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                <Mail className="w-4 h-4" aria-hidden="true" />
                <span>Testa invio SMTP</span>
              </button>
              <button
                type="button"
                onClick={handleRemindAll}
                disabled={actionLoading || participants.length === 0}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#143628] hover:bg-[#0E271D] rounded-lg whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
                <span>
                  {event.status === 'drawn'
                    ? 'Sollecita chi non ha aperto'
                    : 'Invia promemoria a tutti'}
                </span>
              </button>
            </div>
          </div>

          <div
            className={`p-4 rounded-xl border text-xs leading-relaxed ${
              smtpStatus.configured
                ? 'bg-[#F2FBF5] border-[#BBF7D0] text-[#143628]'
                : 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]'
            }`}
          >
            {smtpStatus.configured ? (
              <p>
                <strong className="font-semibold">SMTP Reale Attivo ({smtpStatus.host}:{smtpStatus.port}):</strong> le email vengono spedite automaticamente alle caselle dei destinatari. Usa &ldquo;Testa invio SMTP&rdquo; per verificare subito autenticazione e consegna.
              </p>
            ) : (
              <div className="space-y-1">
                <p>
                  <strong className="font-semibold">Modalità Anteprima Locale (SMTP non rilevato dal server):</strong> mancano nel runtime del server: <span className="font-mono font-semibold">{smtpStatus.missingKeys.join(', ')}</span>.
                </p>
                <p>
                  Su AI Studio imposta questi valori nel pannello <strong>Secrets</strong> (non in <span className="font-mono">.env.example</span>) e riavvia il server; in locale inseriscili in un file <span className="font-mono">.env</span>.
                </p>
              </div>
            )}
          </div>

          {emailLogs.length === 0 ? (
            <p className="text-sm text-[#5C554C] py-8 text-center border border-dashed border-[#E8E2D8] rounded-xl">
              Nessuna email generata finora.
            </p>
          ) : (
            <div className="overflow-x-auto border border-[#E8E2D8] rounded-xl">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#FBF9F5] border-b border-[#E8E2D8] text-xs font-semibold text-[#5C554C]">
                    <th className="py-3 px-4">Data</th>
                    <th className="py-3 px-4">Destinatario</th>
                    <th className="py-3 px-4">Trigger</th>
                    <th className="py-3 px-4">Oggetto</th>
                    <th className="py-3 px-4">Stato</th>
                    <th className="py-3 px-4 text-right">Anteprima</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8E2D8] text-sm">
                  {emailLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-[#FBF9F5]/60">
                      <td className="py-3 px-4 text-xs text-[#6E665D] font-mono tabular-nums whitespace-nowrap">
                        {new Date(log.createdAt).toLocaleString('it-IT', {
                          day: '2-digit',
                          month: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-[#1F1D1A]">{log.recipientName}</div>
                        <div className="text-xs text-[#6E665D]">{log.recipientEmail}</div>
                      </td>
                      <td className="py-3 px-4 text-xs text-[#5C554C]">
                        {EMAIL_TYPE_LABELS[log.type] || log.type}
                      </td>
                      <td className="py-3 px-4 text-[#1F1D1A] max-w-[260px] truncate" title={log.subject}>
                        {log.subject}
                      </td>
                      <td className="py-3 px-4 text-xs font-medium">
                        {log.status === 'sent' && <span className="text-[#16A34A]">Inviata (SMTP)</span>}
                        {log.status === 'preview' && <span className="text-[#143628]">Registrata (Anteprima)</span>}
                        {log.status === 'failed' && (
                          <div>
                            <span className="text-[#9E1B24] font-semibold">Errore invio</span>
                            {log.errorMessage && (
                              <p className="text-[11px] text-[#9E1B24] font-normal mt-0.5 max-w-[220px] break-words">
                                {log.errorMessage}
                              </p>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => setPreviewEmail(log)}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#143628] hover:text-[#9E1B24] cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Leggi</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <div className="mt-8 p-5 sm:p-6 rounded-xl border border-[#E7B8B8] bg-[#FDF8F7]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="max-w-2xl">
            <h3 className="text-sm font-bold text-[#9E1B24] flex items-center gap-2">
              <Trash2 className="w-4 h-4" aria-hidden="true" />
              Zona privacy · Eliminazione evento
            </h3>
            <p className="text-xs text-[#6E665D] mt-1 leading-relaxed">
              Elimina definitivamente l’evento {event.code}, i dati del Master, tutti i partecipanti,
              gli abbinamenti, le esclusioni e i registri delle email. Questa operazione non può essere annullata.
            </p>
          </div>
          <button
            type="button"
            onClick={handleDeleteEvent}
            disabled={actionLoading}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#9E1B24] hover:bg-[#7D141C] rounded-lg disabled:opacity-50 shrink-0"
          >
            <Trash2 className="w-4 h-4" aria-hidden="true" />
            {actionLoading ? 'Operazione in corso...' : 'Elimina evento e tutti i dati'}
          </button>
        </div>
      </div>

      {/* Email Preview Modal */}
      {previewEmail && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Anteprima Email"
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
        >
          <div className="bg-white border border-[#E8E2D8] rounded-2xl max-w-2xl w-full max-h-[85vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E8E2D8] flex items-center justify-between gap-4">
              <div>
                <p className="text-xs text-[#6E665D]">
                  A: {previewEmail.recipientName} ({previewEmail.recipientEmail})
                </p>
                <h4 className="font-semibold text-sm text-[#1F1D1A] mt-0.5">
                  {previewEmail.subject}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setPreviewEmail(null)}
                aria-label="Chiudi anteprima"
                className="p-2 text-[#5C554C] hover:text-[#1F1D1A] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto bg-[#FAF7F2] flex-1 space-y-3">
              {previewEmail.status === 'failed' && previewEmail.errorMessage && (
                <div className="p-3 rounded-lg bg-[#FDF2F2] border border-[#F5C2C7] text-xs text-[#9E1B24]">
                  <strong>Dettaglio errore SMTP:</strong> {previewEmail.errorMessage}
                </div>
              )}
              <iframe
                title="Anteprima Email HTML"
                srcDoc={previewEmail.bodyHtml}
                sandbox=""
                className="w-full min-h-[420px] rounded-xl border border-[#E8E2D8] bg-white"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
