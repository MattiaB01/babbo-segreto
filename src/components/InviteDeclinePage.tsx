/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { CheckCircle2, Loader2, MailX, ShieldCheck } from 'lucide-react';
import { api } from '../lib/api';

interface InviteDeclinePageProps {
  token: string;
}

export function InviteDeclinePage({ token }: InviteDeclinePageProps) {
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleDecline = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await api.declineInvitation(token);
      setMessage(
        result?.message?.trim() ||
          'Il tuo invito è stato rifiutato e i tuoi dati sono stati rimossi.'
      );
      // Remove the one-time token from the visible URL after successful use.
      window.history.replaceState({}, document.title, window.location.pathname);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Non è stato possibile elaborare la richiesta.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen flex items-center justify-center px-5 py-12 bg-[#10251f]">
      <section className="w-full max-w-lg rounded-2xl bg-[#fffdf7] p-7 sm:p-9 shadow-2xl border border-[#e8e1d3]">
        <div className="w-14 h-14 rounded-2xl bg-[#f3e8d4] text-[#9E1B24] flex items-center justify-center mb-6">
          {message ? <CheckCircle2 className="w-7 h-7" /> : <MailX className="w-7 h-7" />}
        </div>
        <p className="text-xs font-bold tracking-[0.18em] uppercase text-[#9c7442] mb-3">Babbo Segreto</p>
        <h1 className="font-display text-3xl font-bold text-[#143628] mb-3">
          {message ? 'Richiesta completata' : 'Non vuoi partecipare?'}
        </h1>
        {message ? (
          <p className="text-sm leading-7 text-[#5C554C]">{message}</p>
        ) : (
          <>
            <p className="text-sm leading-7 text-[#5C554C] mb-5">
              Puoi rifiutare l’invito. Dopo la conferma, il tuo indirizzo email e i dati associati all’invito verranno rimossi dal gruppo. Il link è personale e utilizzabile una sola volta.
            </p>
            <div className="flex items-start gap-3 rounded-xl bg-[#eef2eb] p-4 mb-6 text-sm text-[#31513d]">
              <ShieldCheck className="w-5 h-5 shrink-0 mt-0.5" />
              <p>Il Master non riceverà una notifica che riveli la tua scelta e non potrà recuperare il link dopo l’utilizzo.</p>
            </div>
            {error && <p role="alert" className="text-sm text-[#9E1B24] bg-[#FDF2F2] border border-[#F5C2C7] rounded-lg p-3 mb-4">{error}</p>}
            <button
              type="button"
              onClick={handleDecline}
              disabled={loading}
              className="w-full inline-flex justify-center items-center gap-2 rounded-lg bg-[#9E1B24] hover:bg-[#811720] text-white px-5 py-3.5 text-sm font-semibold transition-colors disabled:opacity-60"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <MailX className="w-4 h-4" />}
              {loading ? 'Eliminazione in corso…' : 'Conferma: rifiuta ed elimina i miei dati'}
            </button>
          </>
        )}
        <p className="text-xs text-[#8a8b7e] mt-7">Se non riconosci questo invito, puoi semplicemente chiudere questa pagina.</p>
      </section>
    </main>
  );
}