/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import { Crown, Eye, Gift, KeyRound, UserPlus } from 'lucide-react';
import { Navbar, type WorkspaceTab } from './components/Navbar';
import { HeroSection } from './components/HeroSection';
import { CreateEventPanel } from './components/CreateEventPanel';
import { JoinPanel } from './components/JoinPanel';
import { RevealPanel } from './components/RevealPanel';
import { MasterDashboard } from './components/MasterDashboard';
import { InviteDeclinePage } from './components/InviteDeclinePage';
import { api } from './lib/api';
import type { MasterDashboardData } from './types';

export default function App() {

  function PaginaEsterna() {
    return (
      <iframe
        src="/privacy.html"
        title="Pagina HTML"
        style={{ width: "100%", height: "80vh", border: "none" }}
      />
    );
  }

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('create');
  const [prefillCode, setPrefillCode] = useState('');
  const [inviteDeclineToken, setInviteDeclineToken] = useState<string | null>(null);

  // Master session kept strictly in React memory
  const [masterToken, setMasterToken] = useState<string | null>(null);
  const [masterDashboard, setMasterDashboard] = useState<MasterDashboardData | null>(null);
  const [justCreatedMasterKey, setJustCreatedMasterKey] = useState<string | null>(null);

  // Master login form state
  const [loginCode, setLoginCode] = useState('');
  const [loginKey, setLoginKey] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [demoLoading, setDemoLoading] = useState(false);
  const [globalError, setGlobalError] = useState<string | null>(null);

  const workspaceRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const codeParam = params.get('code')?.toUpperCase() || '';
    const tabParam = params.get('tab');
    const roleParam = params.get('role');
    const declineParam = params.get('decline');

    if (declineParam) {
      setInviteDeclineToken(declineParam);
      return;
    }

    if (codeParam) {
      setPrefillCode(codeParam);
      setLoginCode(codeParam);
    }

    if (roleParam === 'master') {
      setActiveTab('master');
    } else if (tabParam === 'join' || tabParam === 'reveal' || tabParam === 'create' || tabParam === 'master') {
      setActiveTab(tabParam);
    }
  }, []);

  const scrollToWorkspace = () => {
    setTimeout(() => {
      workspaceRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 40);
  };

  if (inviteDeclineToken) {
    return <InviteDeclinePage token={inviteDeclineToken} />;
  }

  const handleNavigateTab = (tab: WorkspaceTab) => {
    setActiveTab(tab);
    scrollToWorkspace();
  };

  const handleEventCreated = (payload: {
    masterKey: string;
    masterToken: string;
    dashboard: MasterDashboardData;
  }) => {
    setMasterToken(payload.masterToken);
    setMasterDashboard(payload.dashboard);
    setJustCreatedMasterKey(payload.masterKey);
    setPrefillCode(payload.dashboard.event.code);
    setActiveTab('master');
    scrollToWorkspace();
  };

  const handleCreateDemo = async () => {
    setGlobalError(null);
    setDemoLoading(true);
    try {
      const payload = await api.createDemoEvent();
      setMasterToken(payload.masterToken);
      setMasterDashboard(payload.dashboard);
      setJustCreatedMasterKey(payload.masterKey);
      setPrefillCode(payload.dashboard.event.code);
      setActiveTab('master');
      scrollToWorkspace();
    } catch (err: unknown) {
      setGlobalError(err instanceof Error ? err.message : 'Errore creazione gruppo demo.');
    } finally {
      setDemoLoading(false);
    }
  };

  const handleMasterAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setLoginLoading(true);
    try {
      const res = await api.authMaster(loginCode, loginKey);
      setMasterToken(res.masterToken);
      setMasterDashboard(res.dashboard);
      setJustCreatedMasterKey(null);
      setLoginKey('');
    } catch (err: unknown) {
      setLoginError(err instanceof Error ? err.message : 'Credenziali Master non valide.');
    } finally {
      setLoginLoading(false);
    }
  };

  const handleGoToReveal = (code: string) => {
    setPrefillCode(code);
    setActiveTab('reveal');
    scrollToWorkspace();
  };

  const handleMasterLogout = () => {
    setMasterToken(null);
    setMasterDashboard(null);
    setJustCreatedMasterKey(null);
  };

  return (
    <div className="ss-app-shell min-h-screen flex flex-col">
      <Navbar
        onNavigateTab={handleNavigateTab}
        hasActiveMasterSession={Boolean(masterToken && masterDashboard)}
      />

      <main className="flex-1">
        <HeroSection
          onSelectTab={handleNavigateTab}
          onCreateDemo={handleCreateDemo}
          demoLoading={demoLoading}
        />

        <div className="ss-workspace-area">
          {globalError && (
            <div className="max-w-7xl mx-auto px-6 pt-6">
              <div role="alert" className="p-4 text-sm text-[#9E1B24] bg-[#FDF2F2] border border-[#F5C2C7] rounded-xl">
                {globalError}
              </div>
            </div>
          )}

          {/* Interactive Workspace */}
          <section ref={workspaceRef} id="workspace" className="max-w-7xl mx-auto px-6 py-12 lg:py-16">
            {/* Segmented Workflow Switcher */}
            <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
              <div className="inline-flex flex-wrap items-center gap-1.5 p-1.5 bg-[#F1ECE3] border border-[#E2DAD0] rounded-xl">
                <button
                  type="button"
                  onClick={() => setActiveTab('create')}
                  className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${activeTab === 'create'
                      ? 'bg-white text-[#143628] shadow-sm font-semibold'
                      : 'text-[#5C554C] hover:text-[#1F1D1A]'
                    }`}
                >
                  <Gift className="w-4 h-4" aria-hidden="true" />
                  <span>Crea Evento</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('join')}
                  className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${activeTab === 'join'
                      ? 'bg-white text-[#143628] shadow-sm font-semibold'
                      : 'text-[#5C554C] hover:text-[#1F1D1A]'
                    }`}
                >
                  <UserPlus className="w-4 h-4" aria-hidden="true" />
                  <span>Unisciti al Gruppo</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('reveal')}
                  className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${activeTab === 'reveal'
                      ? 'bg-white text-[#9E1B24] shadow-sm font-semibold'
                      : 'text-[#5C554C] hover:text-[#1F1D1A]'
                    }`}
                >
                  <Eye className="w-4 h-4" aria-hidden="true" />
                  <span>Scopri Abbinamento</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('master')}
                  className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${activeTab === 'master'
                      ? 'bg-white text-[#143628] shadow-sm font-semibold'
                      : 'text-[#5C554C] hover:text-[#1F1D1A]'
                    }`}
                >
                  <Crown className="w-4 h-4" aria-hidden="true" />
                  <span>
                    {masterDashboard ? `Console Master (${masterDashboard.event.code})` : 'Area Master'}
                  </span>
                </button>
              </div>
            </div>

            {activeTab === 'create' && <CreateEventPanel onCreated={handleEventCreated} />}

            {activeTab === 'join' && (
              <JoinPanel initialCode={prefillCode} onGoToReveal={handleGoToReveal} />
            )}

            {activeTab === 'reveal' && <RevealPanel initialCode={prefillCode} />}

            {activeTab === 'master' && (
              masterToken && masterDashboard ? (
                <MasterDashboard
                  data={masterDashboard}
                  masterToken={masterToken}
                  justCreatedMasterKey={justCreatedMasterKey}
                  onUpdateData={(updated) => setMasterDashboard(updated)}
                  onDismissBanner={() => {
                    setJustCreatedMasterKey(null);
                  }}
                  onOpenRevealForEvent={handleGoToReveal}
                  onLogout={handleMasterLogout}
                />
              ) : (
                <div className="bg-white border border-[#E8E2D8] rounded-2xl p-6 sm:p-8 lg:p-10 max-w-2xl">
                  <p className="text-xs font-semibold text-[#9E1B24] mb-2">
                    Accesso Riservato
                  </p>
                  <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#143628] mb-2">
                    Accedi alla Console Master
                  </h2>
                  <p className="text-sm text-[#5C554C] leading-relaxed mb-6">
                    Inserisci il Codice Evento e la Chiave Segreta Master che hai ricevuto alla creazione del gruppo per gestire partecipanti, esclusioni, notifiche email ed estrazione.
                  </p>

                  <form onSubmit={handleMasterAuth} className="space-y-4">
                    <div>
                      <label htmlFor="master-login-code" className="block text-sm font-medium text-[#1F1D1A] mb-1.5">
                        Codice Evento
                      </label>
                      <input
                        id="master-login-code"
                        type="text"
                        value={loginCode}
                        onChange={(e) => setLoginCode(e.target.value.toUpperCase())}
                        placeholder="es. NATALE-7K2M"
                        className="w-full px-3.5 py-2.5 text-sm font-mono uppercase bg-[#FBF9F5] border border-[#D8CFC2] rounded-lg focus:outline-none focus:border-[#143628]"
                        required
                      />
                    </div>

                    <div>
                      <label htmlFor="master-login-key" className="block text-sm font-medium text-[#1F1D1A] mb-1.5">
                        Chiave Segreta Master
                      </label>
                      <input
                        id="master-login-key"
                        type="password"
                        value={loginKey}
                        onChange={(e) => setLoginKey(e.target.value)}
                        placeholder="es. MSTR-XXXX-XXXX"
                        className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#FBF9F5] border border-[#D8CFC2] rounded-lg focus:outline-none focus:border-[#143628]"
                        required
                      />
                    </div>

                    {loginError && (
                      <div role="alert" className="p-3.5 text-sm text-[#9E1B24] bg-[#FDF2F2] border border-[#F5C2C7] rounded-lg">
                        {loginError}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={loginLoading}
                      className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-[#143628] hover:bg-[#0E271D] rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <KeyRound className="w-4 h-4" aria-hidden="true" />
                      <span>{loginLoading ? 'Accesso in corso...' : 'Apri Console Master'}</span>
                    </button>
                  </form>
                </div>
              )
            )}
          </section>
        </div>
      </main>

      <footer className="ss-app-footer">
        <div className="ss-app-footer-inner">

          <p className="ss-footer-brand">Babbo Segreto</p>
          <a href="/privacy.html" className="ss-footer-brand">
            Privacy Policy
          </a>
                    <p className="ss-footer-copyright">© 2026 <a href="https://www.mattiabonfanti.it" target="_blank" rel="noopener noreferrer">Mattia Bonfanti</a>. Tutti i diritti riservati.</p>
          <p>Scambio regali con esclusioni familiari, estrazione protetta sul server e accesso tramite PIN segreto.</p>
        </div>
      </footer>
    </div>
  );
}
