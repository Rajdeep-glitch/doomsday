import { DetectionResult } from './detectors/base';

interface DetectionInput extends DetectionResult {
  jobTitle: string;
}

export function aggregateConfidence(detections: DetectionInput[]): DetectionResult | null {
  if (detections.length === 0) return null;

  // We group by technology (assuming input list is already for a single tech)
  const tech = detections[0].technology;

  let totalConfidence = 0;
  const allEvidence = [];

  // Sort by date descending (most recent first)
  detections.sort((a, b) => {
    return new Date(b.evidence[0].date).getTime() - new Date(a.evidence[0].date).getTime();
  });

  for (let i = 0; i < detections.length; i++) {
    const det = detections[i];
    let weight = 1.0;

    // Decay weight for older or subsequent matches
    if (i > 0) weight *= 0.5; // each subsequent match adds less

    // Boost if tech is mentioned in the job title
    const titleRegex = new RegExp(`\\b${escapeRegExp(tech)}\\b`, 'gi');
    if (titleRegex.test(det.jobTitle)) {
      weight *= 1.2;
    }

    totalConfidence += (det.confidence * weight);
    allEvidence.push(...det.evidence);
  }

  // Cap at 100
  let finalConfidence = Math.min(Math.round(totalConfidence), 100);

  return {
    technology: tech,
    confidence: finalConfidence,
    evidence: allEvidence.slice(0, 5) // Keep top 5 pieces of evidence to avoid massive JSON
  };
}

function escapeRegExp(string: string) {
  return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
