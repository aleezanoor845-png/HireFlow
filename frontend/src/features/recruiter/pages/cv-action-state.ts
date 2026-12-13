export type CvAction = 'open' | 'analyze';

export function tryBeginCvAction(inFlight: Set<string>, applicationId: string): boolean {
  if (inFlight.has(applicationId)) return false;
  inFlight.add(applicationId);
  return true;
}

export function finishCvAction(inFlight: Set<string>, applicationId: string): void {
  inFlight.delete(applicationId);
}

export function cvActionLabel(action: CvAction, activeAction?: CvAction, hasAnalysis = false): string {
  if (activeAction === action) return action === 'open' ? 'Opening…' : 'Analyzing…';
  if (action === 'open') return 'Open CV';
  return hasAnalysis ? 'Refresh CV skill analysis' : 'Analyze CV skills';
}
