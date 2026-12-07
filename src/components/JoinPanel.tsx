import React, { useEffect, useState } from 'react';
import { UserPlus, Search, CheckCircle2, Lock, Eye, EyeOff, Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import type { PublicEventSummary } from '../types';

interface JoinPanelProps {
  initialCode?: string;
  onGoToReveal: (code: string) => void;
}

export const JoinPanel: React.FC<JoinPanelProps> = ({ initialCode = '', onGoToReveal }) => {
  const [code, setCode] = useState(initialCode);
  const [eventInfo, setEventInfo] = useState<PublicEventSummary | null>(null);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [familyGroup, setFamilyGroup] = useState('');
  const [wishlist, setWishlist] = useState('');
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);

  const [joinLoading, setJoinLoading] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [joinedSuccess, setJoinedSuccess] = useState<string | null>(null);
  const [deleteName, setDeleteName] = useState('');
  const [deletePin, setDeletePin] = useState('');
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleteSuccess, setDeleteSuccess] = useState<string | null>(null);

  const lookupEvent = async (targetCode: string) => {
    const clean = targetCode.trim().toUpperCase();
    if (!clean) return;
    setLookupLoading(true);
    setLookupError(null);
    setJoinedSuccess(null);
    try {
      const res = await api.getEvent(clean);
      setEventInfo(res.event);
    } catch (err: unknown) {
      setEventInfo(null);
      setLookupError(err instanceof Error ? err.message : 'Evento non trovato.');
    } finally {
      setLookupLoading(false);
    }
  };

  useEffect(() => {
    if (initialCode) {
      setCode(initialCode);
      void lookupEvent(initialCode);
    }
  }, [initialCode]);

  const handleDeleteMyParticipation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!eventInfo || !deleteName.trim() || !deletePin.trim()) return;
    const confirmed = window.confirm(
      eventInfo.status === 'drawn'
        ? 'Confermi la cancellazione dei tuoi dati? Gli abbinamenti già effettuati resteranno validi, ma il tuo nome e le tue informazioni saranno anonimizzati.'
        : 'Confermi di voler eliminare definitivamente la tua partecipazione e i tuoi dati?'
    );
    if (!confirmed) return;

    setDeleteLoading(true);
    setDeleteError(null);
    setDeleteSuccess(null);
    try {
      const result = await api.deleteMyParticipation(eventInfo.code, {
        name: deleteName,
        pin: deletePin,
      });
      setDeleteSuccess(result.message);
      setDeleteName('');
      setDeletePin('');
    } catch (err: unknown) {
      setDeleteError(err instanceof Error ? err.message : 'Impossibile cancellare i dati.');
    } finally {
      setDeleteLoading(false);
    }
  };

  const handleLookupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void lookupEvent(code);
  };

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!eventInfo) return;
    setJoinError(null);
    setJoinLoading(true);
    try {
      const res = await api.joinEvent(eventInfo.code, {
        name,
        email,
        familyGroup,
        wishlist,
        pin,
      });
      setEventInfo(res.event);
      setJoinedSuccess(res.message);
      setName('');
      setEmail('');
      setFamilyGroup('');
      setWishlist('');
      setPin('');
    } catch (err: unknown) {
      setJoinError(err instanceof Error ? err.message : 'Impossibile completare la registrazione.');
    } finally {
      setJoinLoading(false);
    }
  };

  return (
    <div className="bg-white border border-[#E8E2D8] rounded-2xl p-6 sm:p-8 lg:p-10">
      <div className="max-w-2xl mb-7">
        <p className="text-xs font-semibold text-[#9E1B24] mb-2">
          Iscrizione Partecipante
        </p>
        <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#143628] mb-2">
          Unisciti a un gruppo Babbo Segreto
        </h2>
        <p className="text-sm text-[#5C554C] leading-relaxed">
          Inserisci il Codice Evento condiviso dal Master. Potrai registrarti finché il gruppo resta aperto; una volta chiuso dal Master non sarà più possibile aggiungersi.
        </p>
      </div>

      {/* Step 1: Lookup event by code */}
      <form onSubmit={handleLookupSubmit} className="flex flex-col sm:flex-row gap-3 max-w-xl mb-8">
        <div className="flex-1">
          <label htmlFor="join-code" className="sr-only">
            Codice Evento
          </label>
          <input
            id="join-code"
            type="text"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="Inserisci Codice Evento (es. NATALE-7K2M)"
            className="w-full px-3.5 py-2.5 text-sm font-mono uppercase bg-[#FBF9F5] border border-[#D8CFC2] rounded-lg focus:outline-none focus:border-[#143628] focus:ring-2 focus:ring-[#143628]/15"
            required
          />
        </div>
        <button
          type="submit"
          disabled={lookupLoading}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#143628] hover:bg-[#0E271D] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
        >
          <Search className="w-4 h-4" aria-hidden="true" />
          <span>{lookupLoading ? 'Ricerca...' : 'Cerca gruppo'}</span>
        </button>
      </form>

      {lookupError && (
        <div role="alert" className="p-4 text-sm text-[#9E1B24] bg-[#FDF2F2] border border-[#F5C2C7] rounded-lg max-w-xl">
          {lookupError}
        </div>
      )}

      {eventInfo && (
        <div className="pt-6 border-t border-[#E8E2D8]">
          {/* Event summary header */}
          <div className="flex flex-wrap items-start justify-between gap-4 p-5 rounded-xl bg-[#FBF9F5] border border-[#E8E2D8] mb-6">
            <div>
              <p className="text-xs text-[#6E665D]">
                Evento <span className="font-mono font-medium text-[#1F1D1A]">{eventInfo.code}</span> · Master: {eventInfo.masterName}
              </p>
              <h3 className="font-display text-xl font-bold text-[#143628] mt-1">
                {eventInfo.title}
              </h3>
              {eventInfo.description && (
                <p className="text-sm text-[#5C554C] mt-1.5 max-w-2xl">{eventInfo.description}</p>
              )}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-3 text-xs text-[#5C554C] tabular-nums">
                <span>Partecipanti iscritti: {eventInfo.participantCount}</span>
                {eventInfo.budget && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>Budget: {eventInfo.budget}</span>
                  </>
                )}
                {eventInfo.exchangeDate && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>Scambio: {eventInfo.exchangeDate}</span>
                  </>
                )}
              </div>
            </div>

            <div className="text-sm font-semibold">
              {eventInfo.status === 'open' && (
                <span className="text-[#16A34A]">Iscrizioni Aperte</span>
              )}
              {eventInfo.status === 'closed' && (
                <span className="text-[#D97706]">Iscrizioni Chiuse</span>
              )}
              {eventInfo.status === 'drawn' && (
                <span className="text-[#9E1B24]">Estrazione Completata</span>
              )}
            </div>
          </div>

          {joinedSuccess && (
            <div className="p-5 rounded-xl bg-[#F2FBF5] border border-[#BBF7D0] text-[#143628] mb-6 flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-[#16A34A] shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="font-semibold text-sm">{joinedSuccess}</p>
                <p className="text-xs text-[#4A443C] mt-1">
                  Ti abbiamo inviato un’email di conferma. Quando il Master chiuderà le iscrizioni e avvierà l’estrazione, potrai tornare nella scheda &ldquo;Scopri estratto&rdquo; usando il tuo Nome e PIN.
                </p>
              </div>
            </div>
          )}

          {eventInfo.status !== 'open' ? (
            <div className="p-6 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] text-[#1F1D1A]">
              <div className="flex items-start gap-3">
                <Lock className="w-5 h-5 text-[#D97706] shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <h4 className="font-semibold text-base">
                    {eventInfo.status === 'closed'
                      ? 'Il Master ha chiuso le iscrizioni per questo gruppo'
                      : 'L’estrazione per questo gruppo è già stata effettuata'}
                  </h4>
                  <p className="text-sm text-[#5C554C] mt-1">
                    {eventInfo.status === 'closed'
                      ? 'Non è più possibile iscriversi autonomamente. Se hai bisogno di essere aggiunto prima dell’estrazione, contatta direttamente il Master.'
                      : 'Sei già iscritto o invitato? Puoi subito scoprire chi hai estratto inserendo il tuo Nome e il tuo PIN Segreto.'}
                  </p>
                  {eventInfo.status === 'drawn' && (
                    <button
                      type="button"
                      onClick={() => onGoToReveal(eventInfo.code)}
                      className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#9E1B24] hover:bg-[#7D141C] rounded-lg transition-colors cursor-pointer"
                    >
                      Vai a Scopri Abbinamento
                    </button>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <form onSubmit={handleJoinSubmit} className="space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div>
                  <label htmlFor="join-name" className="block text-sm font-medium text-[#1F1D1A] mb-1.5">
                    Nome e Cognome
                  </label>
                  <input
                    id="join-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="es. Giulia Verdi"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FBF9F5] border border-[#D8CFC2] rounded-lg focus:outline-none focus:border-[#143628]"
                    required
                  />
                </div>

                <div>
                  <label htmlFor="join-email" className="block text-sm font-medium text-[#1F1D1A] mb-1.5">
                    Indirizzo Email (per gli avvisi automatici)
                  </label>
                  <input
                    id="join-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="es. giulia@esempio.it"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FBF9F5] border border-[#D8CFC2] rounded-lg focus:outline-none focus:border-[#143628]"
                    required
                  />
                </div>

                <div>
                  <label htmlFor="join-family" className="block text-sm font-medium text-[#1F1D1A] mb-1.5">
                    Famiglia o Gruppo (opzionale)
                  </label>
                  <input
                    id="join-family"
                    type="text"
                    value={familyGroup}
                    onChange={(e) => setFamilyGroup(e.target.value)}
                    placeholder="es. Famiglia Verdi"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FBF9F5] border border-[#D8CFC2] rounded-lg focus:outline-none focus:border-[#143628]"
                  />
                  <p className="text-xs text-[#6E665D] mt-1">
                    Se il Master ha attivato l’esclusione familiare, non pescherai chi ha lo stesso nome gruppo.
                  </p>
                </div>

                <div>
                  <label htmlFor="join-pin" className="block text-sm font-medium text-[#1F1D1A] mb-1.5">
                    Scegli il tuo PIN Segreto (4–8 caratteri)
                  </label>
                  <div className="relative">
                    <input
                      id="join-pin"
                      type={showPin ? 'text' : 'password'}
                      value={pin}
                      onChange={(e) => setPin(e.target.value)}
                      placeholder="es. 4829"
                      autoComplete="off"
                      className="w-full px-3.5 py-2.5 pr-10 text-sm font-mono bg-[#FBF9F5] border border-[#D8CFC2] rounded-lg focus:outline-none focus:border-[#143628]"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPin((s) => !s)}
                      aria-label={showPin ? 'Nascondi PIN' : 'Mostra PIN'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[#5C554C] hover:text-[#1F1D1A] cursor-pointer"
                    >
                      {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <p className="text-xs text-[#6E665D] mt-1">
                    Ti servirà per scoprire a video il tuo abbinamento dopo l’estrazione.
                  </p>
                </div>

                <div className="md:col-span-2">
                  <label htmlFor="join-wishlist" className="block text-sm font-medium text-[#1F1D1A] mb-1.5">
                    Idee regalo o preferenze (opzionale)
                  </label>
                  <input
                    id="join-wishlist"
                    type="text"
                    value={wishlist}
                    onChange={(e) => setWishlist(e.target.value)}
                    placeholder="es. Cioccolato fondente, vinili jazz, calzini natalizi..."
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FBF9F5] border border-[#D8CFC2] rounded-lg focus:outline-none focus:border-[#143628]"
                  />
                </div>
              </div>

              {joinError && (
                <div role="alert" className="p-3.5 text-sm text-[#9E1B24] bg-[#FDF2F2] border border-[#F5C2C7] rounded-lg">
                  {joinError}
                </div>
              )}

              <button
                type="submit"
                disabled={joinLoading}
                className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-[#9E1B24] hover:bg-[#7D141C] rounded-lg transition-colors cursor-pointer disabled:opacity-50"
              >
                <UserPlus className="w-4 h-4" aria-hidden="true" />
                <span>{joinLoading ? 'Registrazione in corso...' : 'Completa iscrizione'}</span>
              </button>
            </form>
          )}

          <div className="mt-8 pt-6 border-t border-[#E8E2D8]">
            <h4 className="text-sm font-semibold text-[#5C554C] flex items-center gap-2">
              <Trash2 className="w-4 h-4" aria-hidden="true" />
              Privacy e cancellazione dei dati
            </h4>
            <p className="text-xs text-[#6E665D] mt-1 mb-3 max-w-2xl">
              Puoi richiedere la cancellazione della tua partecipazione verificando la tua identità con nome e PIN.
              {eventInfo.status === 'drawn'
                ? ' Dopo l’estrazione, i dati identificativi saranno anonimizzati: chi era stato abbinato a te vedrà un nominativo anonimizzato.'
                : ' Prima dell’estrazione, la partecipazione e i relativi dati saranno eliminati.'}
            </p>
            {deleteSuccess ? (
              <div role="status" className="p-3 text-sm text-[#166534] bg-[#F0FDF4] border border-[#BBF7D0] rounded-lg">
                {deleteSuccess}
              </div>
            ) : (
              <form onSubmit={handleDeleteMyParticipation} className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-3 max-w-3xl">
                <input
                  type="text"
                  value={deleteName}
                  onChange={(e) => setDeleteName(e.target.value)}
                  placeholder="Nome e cognome"
                  aria-label="Nome per cancellazione dati"
                  className="w-full px-3 py-2 text-sm bg-[#FBF9F5] border border-[#D8CFC2] rounded-lg"
                  required
                />
                <input
                  type="password"
                  value={deletePin}
                  onChange={(e) => setDeletePin(e.target.value)}
                  placeholder="PIN segreto"
                  aria-label="PIN per cancellazione dati"
                  autoComplete="off"
                  className="w-full px-3 py-2 text-sm font-mono bg-[#FBF9F5] border border-[#D8CFC2] rounded-lg"
                  required
                />
                <button
                  type="submit"
                  disabled={deleteLoading}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold text-[#9E1B24] border border-[#E7B8B8] hover:bg-[#FDF2F2] rounded-lg disabled:opacity-50"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                  {deleteLoading ? 'Cancellazione...' : 'Elimina i miei dati'}
                </button>
                {deleteError && (
                  <p role="alert" className="sm:col-span-3 text-xs text-[#9E1B24]">{deleteError}</p>
                )}
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
