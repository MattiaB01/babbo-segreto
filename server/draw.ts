import crypto from 'crypto';
import type { DrawFeasibility } from '../src/types';

export interface DrawParticipant {
  id: string;
  name: string;
  familyGroup: string;
}

export interface DrawExclusion {
  giverId: string;
  blockedId: string;
}

function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function buildAllowedGraph(
  participants: DrawParticipant[],
  manualExclusions: DrawExclusion[],
  autoExcludeFamilies: boolean
): {
  allowed: Map<string, string[]>;
  blockedPairsCount: number;
} {
  const blocked = new Map<string, Set<string>>();
  for (const p of participants) {
    blocked.set(p.id, new Set([p.id])); // Never self-gift
  }

  let extraBlockedCount = 0;

  for (const ex of manualExclusions) {
    if (ex.giverId === ex.blockedId) continue;
    const set = blocked.get(ex.giverId);
    if (set && !set.has(ex.blockedId)) {
      set.add(ex.blockedId);
      extraBlockedCount++;
    }
  }

  if (autoExcludeFamilies) {
    for (let i = 0; i < participants.length; i++) {
      const famA = participants[i].familyGroup.trim().toLowerCase();
      if (!famA) continue;
      for (let j = 0; j < participants.length; j++) {
        if (i === j) continue;
        const famB = participants[j].familyGroup.trim().toLowerCase();
        if (famA === famB) {
          const set = blocked.get(participants[i].id);
          if (set && !set.has(participants[j].id)) {
            set.add(participants[j].id);
            extraBlockedCount++;
          }
        }
      }
    }
  }

  const allowed = new Map<string, string[]>();
  const allIds = participants.map((p) => p.id);

  for (const p of participants) {
    const blockedSet = blocked.get(p.id) || new Set([p.id]);
    allowed.set(
      p.id,
      allIds.filter((candidateId) => !blockedSet.has(candidateId))
    );
  }

  return { allowed, blockedPairsCount: extraBlockedCount };
}

export function solveSecretSantaDraw(
  participants: DrawParticipant[],
  manualExclusions: DrawExclusion[],
  autoExcludeFamilies: boolean
): Map<string, string> | null {
  if (participants.length < 3) {
    return null;
  }

  const { allowed } = buildAllowedGraph(participants, manualExclusions, autoExcludeFamilies);

  for (const p of participants) {
    if ((allowed.get(p.id)?.length ?? 0) === 0) {
      return null;
    }
  }

  // Order givers by Minimum Remaining Values (fewest valid recipients first), randomized ties
  const orderedGivers = shuffleArray(participants).sort((a, b) => {
    const lenA = allowed.get(a.id)?.length ?? 0;
    const lenB = allowed.get(b.id)?.length ?? 0;
    return lenA - lenB;
  });

  // Shuffle allowed candidates for each giver so every run is cryptographically unpredictable
  const shuffledAllowed = new Map<string, string[]>();
  for (const p of participants) {
    shuffledAllowed.set(p.id, shuffleArray(allowed.get(p.id) || []));
  }

  const assignments = new Map<string, string>();
  const usedRecipients = new Set<string>();
  let steps = 0;
  const MAX_STEPS = 200000;

  function backtrack(index: number): boolean {
    if (steps > MAX_STEPS) return false;
    steps++;

    if (index === orderedGivers.length) {
      return true;
    }

    const giver = orderedGivers[index];
    const candidates = shuffledAllowed.get(giver.id) || [];

    for (const recipientId of candidates) {
      if (usedRecipients.has(recipientId)) continue;

      // Forward check: ensure remaining unassigned givers still have >= 1 available recipient
      usedRecipients.add(recipientId);
      let deadEnd = false;
      for (let k = index + 1; k < orderedGivers.length; k++) {
        const futureGiver = orderedGivers[k];
        const futureOptions = shuffledAllowed.get(futureGiver.id) || [];
        let hasValidOption = false;
        for (const opt of futureOptions) {
          if (!usedRecipients.has(opt)) {
            hasValidOption = true;
            break;
          }
        }
        if (!hasValidOption) {
          deadEnd = true;
          break;
        }
      }

      if (!deadEnd) {
        assignments.set(giver.id, recipientId);
        if (backtrack(index + 1)) {
          return true;
        }
        assignments.delete(giver.id);
      }

      usedRecipients.delete(recipientId);
    }

    return false;
  }

  const solved = backtrack(0);
  return solved ? assignments : null;
}

export function analyzeDrawFeasibility(
  participants: DrawParticipant[],
  manualExclusions: DrawExclusion[],
  autoExcludeFamilies: boolean
): DrawFeasibility {
  const { allowed, blockedPairsCount } = buildAllowedGraph(
    participants,
    manualExclusions,
    autoExcludeFamilies
  );

  if (participants.length < 3) {
    return {
      feasible: false,
      reason: `Servono almeno 3 partecipanti per avviare l'estrazione segreta (attuali: ${participants.length}).`,
      blockedPairsCount,
    };
  }

  for (const p of participants) {
    const count = allowed.get(p.id)?.length ?? 0;
    if (count === 0) {
      return {
        feasible: false,
        reason: `${p.name} ha troppe esclusioni e non può pescare nessun altro partecipante.`,
        blockedPairsCount,
      };
    }
  }

  const solution = solveSecretSantaDraw(participants, manualExclusions, autoExcludeFamilies);
  if (!solution) {
    return {
      feasible: false,
      reason:
        'Le esclusioni attuali rendono matematicamente impossibile un abbinamento completo senza ripetizioni. Riduci qualche vincolo.',
      blockedPairsCount,
    };
  }

  return {
    feasible: true,
    blockedPairsCount,
  };
}
