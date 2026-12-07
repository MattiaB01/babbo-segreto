import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Gift, Lock, Calendar, Wallet, RotateCcw, Eye, EyeOff } from 'lucide-react';
import { api } from '../lib/api';
import type { RevealResult } from '../types';

interface RevealPanelProps {
  initialCode?: string;
}

export const RevealPanel: React.FC<RevealPanelProps> = ({ initialCode = '' }) => {
  const [code, setCode] = useState(initialCode);
  const [name, setName] = useState('');
  const [pin, setPin] = useState('');

  useEffect(() => {
    if (initialCode) {
      setCode(initialCode);
    }
  }, [initialCode]);
  const [showPin, setShowPin] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<RevealResult | null>(null);
  const [envelopeOpened, setEnvelopeOpened] = useState(false);
  const [imgError, setImgError] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!code.trim() || !name.trim() || !pin.trim()) {
      setError('Compila Codice Evento, Nome e PIN Segreto.');
      return;
    }

    setLoading(true);
    try {
      const data = await api.revealMatch(code, { name, pin });
      setResult(data);
      setEnvelopeOpened(false);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Impossibile verificare le credenziali.');
    } finally {
      setLoading(false);
    }
  };

  const handleReset = () => {
    setResult(null);
    setEnvelopeOpened(false);
    setPin('');
    setError(null);
  };

  return (
    <div className="bg-white border border-[#E8E2D8] rounded-2xl overflow-hidden">
      <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
        {/* Left: Credentials or Reveal Controls */}
        <div className="lg:col-span-6 p-6 sm:p-8 lg:p-10 flex flex-col justify-center">
          <p className="text-xs font-semibold text-[#9E1B24] mb-2">
            Busta Segreta · Accesso Partecipante
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#143628] mb-3">
            Scopri a chi dovrai fare il regalo
          </h2>
          <p className="text-sm text-[#5C554C] leading-relaxed mb-6">
            Inserisci il codice del gruppo, il tuo nome esatto e il tuo PIN segreto. L’abbinamento resta visibile solo sul tuo schermo.
          </p>

          {!result ? (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="reveal-code" className="block text-sm font-medium text-[#1F1D1A] mb-1.5">
                  Codice Evento
                </label>
                <input
                  id="reveal-code"
                  type="text"
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  placeholder="es. NATALE-7K2M"
                  className="w-full px-3.5 py-2.5 text-sm font-mono uppercase bg-[#FBF9F5] border border-[#D8CFC2] rounded-lg focus:outline-none focus:border-[#143628] focus:ring-2 focus:ring-[#143628]/15"
                  required
                />
              </div>

              <div>
                <label htmlFor="reveal-name" className="block text-sm font-medium text-[#1F1D1A] mb-1.5">
                  Il tuo Nome
                </label>
                <input
                  id="reveal-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="es. Elena Rossi"
                  className="w-full px-3.5 py-2.5 text-sm bg-[#FBF9F5] border border-[#D8CFC2] rounded-lg focus:outline-none focus:border-[#143628] focus:ring-2 focus:ring-[#143628]/15"
                  required
                />
              </div>

              <div>
                <label htmlFor="reveal-pin" className="block text-sm font-medium text-[#1F1D1A] mb-1.5">
                  PIN Segreto
                </label>
                <div className="relative">
                  <input
                    id="reveal-pin"
                    type={showPin ? 'text' : 'password'}
                    value={pin}
                    onChange={(e) => setPin(e.target.value)}
                    placeholder="4–8 caratteri"
                    autoComplete="off"
                    className="w-full px-3.5 py-2.5 pr-10 text-sm font-mono bg-[#FBF9F5] border border-[#D8CFC2] rounded-lg focus:outline-none focus:border-[#143628] focus:ring-2 focus:ring-[#143628]/15"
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
              </div>

              {error && (
                <div
                  role="alert"
                  className="p-3.5 text-sm text-[#9E1B24] bg-[#FDF2F2] border border-[#F5C2C7] rounded-lg"
                >
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-[#9E1B24] hover:bg-[#7D141C] rounded-lg transition-colors cursor-pointer disabled:opacity-50"
              >
                <Lock className="w-4 h-4" aria-hidden="true" />
                <span>{loading ? 'Verifica in corso...' : 'Verifica e prepara la busta'}</span>
              </button>
            </form>
          ) : (
            <div className="space-y-5">
              <div className="p-4 rounded-xl bg-[#FBF9F5] border border-[#E8E2D8]">
                <p className="text-xs text-[#6E665D]">Accesso verificato per</p>
                <p className="font-display text-lg font-semibold text-[#143628] mt-0.5">
                  {result.giver.name}
                </p>
                <p className="text-xs text-[#5C554C] mt-1">
                  {result.event.title} · <span className="font-mono">{result.event.code}</span>
                </p>
              </div>

              {!envelopeOpened ? (
                <button
                  type="button"
                  onClick={() => setEnvelopeOpened(true)}
                  className="w-full inline-flex items-center justify-center gap-2.5 px-6 py-4 text-base font-semibold text-white bg-[#143628] hover:bg-[#0E271D] rounded-xl transition-colors cursor-pointer"
                >
                  <Gift className="w-5 h-5 text-[#E8C988]" aria-hidden="true" />
                  <span>Rompi il sigillo e scopri il nome</span>
                </button>
              ) : (
                <p className="text-sm text-[#5C554C]">
                  Ricorda di mantenere il segreto fino allo scambio regali! Quando hai finito, nascondi la schermata se qualcuno è vicino.
                </p>
              )}

              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-2 text-sm font-medium text-[#5C554C] hover:text-[#1F1D1A] cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                <span>Esci e nascondi risultato</span>
              </button>
            </div>
          )}
        </div>

        {/* Right: Mystery Envelope Stage */}
        <div className="lg:col-span-6 bg-[#143628] text-[#FAF7F2] p-6 sm:p-8 lg:p-10 flex items-center justify-center relative overflow-hidden min-h-[340px]">
          <AnimatePresence mode="wait">
            {!result || !envelopeOpened ? (
              <motion.div
                key="sealed-envelope"
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                transition={{ duration: 0.25 }}
                className="w-full max-w-md text-center"
              >
                <div className="rounded-xl overflow-hidden border border-white/15 mb-5 bg-[#0E271D]">
                  {!imgError ? (
                    <img
                      src="/src/assets/images/reveal_mystery_envelope_1795948422162.jpg"
                      alt="Busta in carta cotone sigillata con ceralacca rossa natalizia"
                      referrerPolicy="no-referrer"
                      onError={() => setImgError(true)}
                      className="w-full aspect-[4/3] object-cover"
                    />
                  ) : (
                    <div className="w-full aspect-[4/3] flex items-center justify-center p-6">
                      <Gift className="w-12 h-12 text-[#E8C988]" aria-hidden="true" />
                    </div>
                  )}
                </div>
                <p className="font-display text-xl font-semibold text-white">
                  {result ? 'La tua busta è pronta!' : 'Il biglietto ti aspetta'}
                </p>
                <p className="text-sm text-[#E8E2D8]/80 mt-1.5">
                  {result
                    ? 'Premi "Rompi il sigillo" a sinistra per svelare il nome.'
                    : 'Solo chi possiede Nome e PIN corretti può aprire questo sigillo.'}
                </p>
              </motion.div>
            ) : (
              <motion.div
                key="opened-card"
                initial={{ opacity: 0, y: 16, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                className="w-full max-w-md bg-[#FBF9F5] text-[#1F1D1A] rounded-2xl p-7 border border-[#E8C988]/60"
              >
                <p className="text-xs font-semibold text-[#9E1B24] mb-2">
                  Abbinamento segreto svelato
                </p>
                <p className="text-sm text-[#5C554C]">Quest’anno farai il regalo a:</p>

                <h3 className="font-display text-3xl sm:text-4xl font-bold text-[#143628] mt-2 mb-2">
                  {result.recipient.name}
                </h3>

                {result.recipient.familyGroup && (
                  <p className="text-xs font-medium text-[#6E665D] mb-4">
                    Gruppo / Famiglia: {result.recipient.familyGroup}
                  </p>
                )}

                <div className="mt-5 pt-5 border-t border-[#E8E2D8] space-y-3 text-sm">
                  <div>
                    <p className="text-xs font-semibold text-[#5C554C] mb-1">
                      Idee regalo & Preferenze
                    </p>
                    <p className="text-[#1F1D1A] bg-white border border-[#E8E2D8] rounded-lg p-3 leading-relaxed">
                      {result.recipient.wishlist
                        ? result.recipient.wishlist
                        : 'Nessuna preferenza specificata — spazio alla tua creatività natalizia!'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-2 text-xs text-[#5C554C]">
                    {result.event.budget && (
                      <span className="inline-flex items-center gap-1.5">
                        <Wallet className="w-3.5 h-3.5 text-[#9E1B24]" aria-hidden="true" />
                        <span>Budget: {result.event.budget}</span>
                      </span>
                    )}
                    {result.event.exchangeDate && (
                      <span className="inline-flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-[#143628]" aria-hidden="true" />
                        <span>Scambio: {result.event.exchangeDate}</span>
                      </span>
                    )}
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
};
