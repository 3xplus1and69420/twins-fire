// Skill #14 (exercise-media-diagrams): diagramas SVG ligeros con viewBox uniforme y sin texto quemado.

export function renderEquipmentDiagramSVG(equipment = 'dumbbell') {
  const common = 'viewBox="0 0 64 48" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';
  switch (equipment) {
    case 'barbell':
      return `<svg ${common}><line x1="8" y1="24" x2="56" y2="24"/><rect x="12" y="13" width="5" height="22" rx="1.5"/><rect x="47" y="13" width="5" height="22" rx="1.5"/><rect x="19" y="17" width="3" height="14" rx="1"/><rect x="42" y="17" width="3" height="14" rx="1"/></svg>`;
    case 'dumbbell':
      return `<svg ${common}><line x1="19" y1="24" x2="45" y2="24"/><rect x="12" y="15" width="7" height="18" rx="2"/><rect x="45" y="15" width="7" height="18" rx="2"/></svg>`;
    case 'machine':
      return `<svg ${common}><rect x="14" y="8" width="12" height="32" rx="2"/><line x1="14" y1="16" x2="26" y2="16"/><line x1="14" y1="24" x2="26" y2="24"/><line x1="14" y1="32" x2="26" y2="32"/><path d="M26 14 H42 L48 28 H34"/><line x1="48" y1="28" x2="48" y2="40"/></svg>`;
    case 'cardio':
      return `<svg ${common}><polyline points="8,26 19,26 24,13 31,35 38,20 43,26 56,26"/></svg>`;
    default: // calisthenics
      return `<svg ${common}><circle cx="32" cy="11" r="4"/><path d="M20 20 H44 M32 15 V30 M32 30 L24 41 M32 30 L40 41"/></svg>`;
  }
}
