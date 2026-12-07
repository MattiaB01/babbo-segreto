import React, { useState } from 'react';
import { Crown, Eye, EyeOff } from 'lucide-react';
import { api } from '../lib/api';
import type { MasterDashboardData } from '../types';

interface CreateEventPanelProps {
  onCreated: (payload: {
    masterKey: string;
    masterToken: string;
    dashboard: MasterDashboardData;
  }) => void;
}

export const CreateEventPanel: React.FC<CreateEventPanelProps> = ({ onCreated }) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [budget, setBudget] = useState('');
  const [exchangeDate, setExchangeDate] = useState('');
  const [masterName, setMasterName] = useState('');
  const [masterEmail, setMasterEmail] = useState('');
  const [masterParticipates, setMasterParticipates] = useState(true);
  const [masterFamilyGroup, setMasterFamilyGroup] = useState('');
  const [masterWishlist, setMasterWishlist] = useState('');
  const [masterPin, setMasterPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [autoExcludeFamilies, setAutoExcludeFamilies] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const data = await api.createEvent({
        title,
        description,
        budget,
        exchangeDate,
        masterName,
        masterEmail,
        masterParticipates,
        masterFamilyGroup,
        masterWishlist,
        masterPin,
        autoExcludeFamilies,
      });
      onCreated(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Errore nella creazione dell’evento.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-white border border-[#E8E2D8] rounded-2xl p-6 sm:p-8 lg:p-10">
      <div className="max-w-2xl mb-8">
        <p className="text-xs font-semibold text-[#9E1B24] mb-2">
          Nuovo Evento · Ruolo Master
        </p>
        <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#143628] mb-2">
          Crea il tuo gruppo Babbo Segreto
        </h2>
        <p className="text-sm text-[#5C554C] leading-relaxed">
          Chi crea l’evento diventa automaticamente <strong>Master</strong>: potrà invitare membri, gestire il database partecipanti, impostare le esclusioni familiari, chiudere le iscrizioni e dare il via all’estrazione.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="md:col-span-2">
            <label htmlFor="create-title" className="block text-sm font-medium text-[#1F1D1A] mb-1.5">
              Nome dell’evento
            </label>
            <input
              id="create-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="es. Natale in Famiglia Rossi 2026"
              className="w-full px-3.5 py-2.5 text-sm bg-[#FBF9F5] border border-[#D8CFC2] rounded-lg focus:outline-none focus:border-[#143628] focus:ring-2 focus:ring-[#143628]/15"
              required
            />
          </div>

          <div>
            <label htmlFor="create-budget" className="block text-sm font-medium text-[#1F1D1A] mb-1.5">
              Budget indicativo (opzionale)
            </label>
            <input
              id="create-budget"
              type="text"
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
              placeholder="es. 5 €"
              className="w-full px-3.5 py-2.5 text-sm bg-[#FBF9F5] border border-[#D8CFC2] rounded-lg focus:outline-none focus:border-[#143628] focus:ring-2 focus:ring-[#143628]/15"
            />
          </div>

          <div>
            <label htmlFor="create-date" className="block text-sm font-medium text-[#1F1D1A] mb-1.5">
              Data scambio regali (opzionale)
            </label>
            <input
              id="create-date"
              type="text"
              value={exchangeDate}
              onChange={(e) => setExchangeDate(e.target.value)}
              placeholder="es. 24 Dicembre"
              className="w-full px-3.5 py-2.5 text-sm bg-[#FBF9F5] border border-[#D8CFC2] rounded-lg focus:outline-none focus:border-[#143628] focus:ring-2 focus:ring-[#143628]/15"
            />
          </div>

          <div className="md:col-span-2">
            <label htmlFor="create-desc" className="block text-sm font-medium text-[#1F1D1A] mb-1.5">
              Regole o note per il gruppo (opzionale)
            </label>
            <textarea
              id="create-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="es. Regalo fatto a mano oppure piccolo pensiero divertente sotto l'albero!"
              className="w-full px-3.5 py-2.5 text-sm bg-[#FBF9F5] border border-[#D8CFC2] rounded-lg focus:outline-none focus:border-[#143628] focus:ring-2 focus:ring-[#143628]/15"
            />
          </div>
        </div>

        <div className="pt-6 border-t border-[#E8E2D8]">
          <h3 className="font-display text-lg font-semibold text-[#1F1D1A] mb-4">
            Dati del Master
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div>
              <label htmlFor="create-master-name" className="block text-sm font-medium text-[#1F1D1A] mb-1.5">
                Il tuo Nome (Master)
              </label>
              <input
                id="create-master-name"
                type="text"
                value={masterName}
                onChange={(e) => setMasterName(e.target.value)}
                placeholder="es. Marco Rossi"
                className="w-full px-3.5 py-2.5 text-sm bg-[#FBF9F5] border border-[#D8CFC2] rounded-lg focus:outline-none focus:border-[#143628] focus:ring-2 focus:ring-[#143628]/15"
                required
              />
            </div>

            <div>
              <label htmlFor="create-master-email" className="block text-sm font-medium text-[#1F1D1A] mb-1.5">
                Email del Master (per notifiche)
              </label>
              <input
                id="create-master-email"
                type="email"
                value={masterEmail}
                onChange={(e) => setMasterEmail(e.target.value)}
                placeholder="es. marco@esempio.it"
                className="w-full px-3.5 py-2.5 text-sm bg-[#FBF9F5] border border-[#D8CFC2] rounded-lg focus:outline-none focus:border-[#143628] focus:ring-2 focus:ring-[#143628]/15"
                required
              />
            </div>
          </div>

          <div className="mt-5 space-y-3">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={autoExcludeFamilies}
                onChange={(e) => setAutoExcludeFamilies(e.target.checked)}
                className="mt-1 h-4 w-4 rounded border-[#D8CFC2] text-[#143628] focus:ring-[#143628]"
              />
              <span className="text-sm text-[#1F1D1A]">
                <strong className="font-semibold">Escludi automaticamente i membri della stessa famiglia o gruppo</strong>
                <span className="block text-xs text-[#5C554C] mt-0.5">
                  Chi appartiene allo stesso gruppo familiare non potrà mai pescarsi a vicenda (puoi comunque aggiungere altre esclusioni manuali).
                </span>
              </span>
            </label>

            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={masterParticipates}
                onChange={(e) => setMasterParticipates(e.target.checked)}
                className="mt-1 h-4 w-4 rounded border-[#D8CFC2] text-[#143628] focus:ring-[#143628]"
              />
              <span className="text-sm text-[#1F1D1A]">
                <strong className="font-semibold">Partecipo anch’io allo scambio regali</strong>
                <span className="block text-xs text-[#5C554C] mt-0.5">
                  Disattivalo se vuoi fare solo da organizzatore esterno senza ricevere né fare regali.
                </span>
              </span>
            </label>
          </div>

          {masterParticipates && (
            <div className="mt-5 p-5 rounded-xl bg-[#FBF9F5] border border-[#E8E2D8] grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label htmlFor="create-master-family" className="block text-xs font-medium text-[#1F1D1A] mb-1.5">
                  La tua Famiglia / Gruppo
                </label>
                <input
                  id="create-master-family"
                  type="text"
                  value={masterFamilyGroup}
                  onChange={(e) => setMasterFamilyGroup(e.target.value)}
                  placeholder="es. Famiglia Rossi"
                  className="w-full px-3 py-2 text-sm bg-white border border-[#D8CFC2] rounded-lg focus:outline-none focus:border-[#143628]"
                />
              </div>

              <div>
                <label htmlFor="create-master-pin" className="block text-xs font-medium text-[#1F1D1A] mb-1.5">
                  Il tuo PIN Segreto (4–8 car.)
                </label>
                <div className="relative">
                  <input
                    id="create-master-pin"
                    type={showPin ? 'text' : 'password'}
                    value={masterPin}
                    onChange={(e) => setMasterPin(e.target.value)}
                    placeholder="es. 1234"
                    autoComplete="off"
                    className="w-full px-3 py-2 pr-9 text-sm font-mono bg-white border border-[#D8CFC2] rounded-lg focus:outline-none focus:border-[#143628]"
                    required={masterParticipates}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPin((s) => !s)}
                    aria-label={showPin ? 'Nascondi PIN' : 'Mostra PIN'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-[#5C554C] hover:text-[#1F1D1A] cursor-pointer"
                  >
                    {showPin ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="create-master-wishlist" className="block text-xs font-medium text-[#1F1D1A] mb-1.5">
                  Le tue idee regalo (opz.)
                </label>
                <input
                  id="create-master-wishlist"
                  type="text"
                  value={masterWishlist}
                  onChange={(e) => setMasterWishlist(e.target.value)}
                  placeholder="es. Libri, tè verde..."
                  className="w-full px-3 py-2 text-sm bg-white border border-[#D8CFC2] rounded-lg focus:outline-none focus:border-[#143628]"
                />
              </div>
            </div>
          )}
        </div>

        {error && (
          <div
            role="alert"
            className="p-3.5 text-sm text-[#9E1B24] bg-[#FDF2F2] border border-[#F5C2C7] rounded-lg"
          >
            {error}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
          <p className="text-xs text-[#5C554C]">
            Alla conferma riceverai il Codice Evento e la Chiave Segreta Master (inviati anche via email).
          </p>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-[#9E1B24] hover:bg-[#7D141C] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <Crown className="w-4 h-4" aria-hidden="true" />
            <span>{loading ? 'Creazione evento...' : 'Crea evento e apri Console Master'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
