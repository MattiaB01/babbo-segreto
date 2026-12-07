import React, { useState } from 'react';
import { ArrowRight, Gift, Menu, X } from 'lucide-react';

export type WorkspaceTab = 'create' | 'join' | 'reveal' | 'master';

interface NavbarProps {
  onNavigateTab: (tab: WorkspaceTab) => void;
  hasActiveMasterSession: boolean;
}

export const Navbar: React.FC<NavbarProps> = ({ onNavigateTab, hasActiveMasterSession }) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const navigate = (tab: WorkspaceTab) => {
    setMenuOpen(false);
    onNavigateTab(tab);
  };

  return (
    <header className="ss-topbar">
      <a className="ss-brand" href="#top" aria-label="Babbo Segreto, home">
        <span className="ss-brand-mark"><Gift size={19} strokeWidth={2.2} /></span>
        <span>babbo<span className="ss-brand-light">segreto</span></span><span className="ss-brand-dot">.</span>
      </a>
      <nav className={menuOpen ? 'ss-nav-links ss-nav-open' : 'ss-nav-links'}>
        <a href="#come-funziona" onClick={() => setMenuOpen(false)}>Come funziona</a>
        <button type="button" onClick={() => navigate('create')}>Crea evento</button>
        <button type="button" onClick={() => navigate('join')}>Partecipa</button>
        <button type="button" onClick={() => navigate('reveal')}>Scopri abbinamento</button>
        <button type="button" className="ss-nav-join" onClick={() => navigate(hasActiveMasterSession ? 'master' : 'create')}>
          {hasActiveMasterSession ? 'Console Master' : 'Inizia ora'} <ArrowRight size={15} />
        </button>
      </nav>
      <button type="button" className="ss-menu-toggle" aria-label={menuOpen ? 'Chiudi il menu' : 'Apri il menu'} onClick={() => setMenuOpen(!menuOpen)}>
        {menuOpen ? <X /> : <Menu />}
      </button>
    </header>
  );
};
