// Formats prêts pour chaque plateforme : taille d'image, sens, durée maximale acceptée par la plateforme.
// Limites relevées en décembre 2026 (elles changent souvent) ; ClawdTrust applique en plus ses propres limites
// (1 min, 5 min pour les histoires).
export const PLATFORMS = {
  libre: { fr: 'Libre (je choisis le format)', en: 'Free (I pick the format)', format: null },
  youtube: { fr: 'YouTube', en: 'YouTube', format: '16:9', max: 43200, tip: { fr: 'Vidéo horizontale classique.', en: 'Classic horizontal video.' } },
  shorts: { fr: 'YouTube Shorts', en: 'YouTube Shorts', format: '9:16', max: 180, tip: { fr: 'Vertical, 3 min au plus.', en: 'Vertical, 3 min max.' } },
  tiktok: { fr: 'TikTok', en: 'TikTok', format: '9:16', max: 600, tip: { fr: 'Vertical plein écran.', en: 'Full-screen vertical.' } },
  reels: { fr: 'Instagram Reels', en: 'Instagram Reels', format: '9:16', max: 180, tip: { fr: 'Vertical ; moins de 3 min pour toucher de nouvelles personnes.', en: 'Vertical; under 3 min to reach new people.' } },
  insta: { fr: 'Instagram publication', en: 'Instagram post', format: '4:5', max: 3600, tip: { fr: 'Portrait 4:5, prend le plus de place dans le fil.', en: '4:5 portrait, takes the most room in the feed.' } },
  story: { fr: 'Story Instagram ou Facebook', en: 'Instagram or Facebook Story', format: '9:16', max: 60, tip: { fr: 'Vertical, 60 s par story.', en: 'Vertical, 60 s per story.' } },
  facebook: { fr: 'Facebook (fil)', en: 'Facebook (feed)', format: '4:5', max: 14400, tip: { fr: 'Portrait 4:5 dans le fil.', en: '4:5 portrait in the feed.' } },
  x: { fr: 'X (Twitter)', en: 'X (Twitter)', format: '16:9-720', max: 140, tip: { fr: 'Horizontal 1280 × 720 ; 2 min 20 s au plus sans abonnement Premium.', en: '1280 × 720 landscape; 2 min 20 s max without Premium.' } },
  linkedin: { fr: 'LinkedIn', en: 'LinkedIn', format: '1:1', max: 600, tip: { fr: 'Carré, bien lisible sur ordinateur et téléphone.', en: 'Square, readable on desktop and phone.' } },
  snapchat: { fr: 'Snapchat', en: 'Snapchat', format: '9:16', max: 180, tip: { fr: 'Vertical plein écran.', en: 'Full-screen vertical.' } },
  pinterest: { fr: 'Pinterest', en: 'Pinterest', format: '2:3', max: 900, tip: { fr: 'Épingle verticale 2:3.', en: '2:3 vertical pin.' } },
  whatsapp: { fr: 'Statut WhatsApp', en: 'WhatsApp Status', format: '9:16-720', max: 90, tip: { fr: 'Vertical 720 × 1280 (la HD n\'est pas gardée en statut), 90 s au plus.', en: '720 × 1280 vertical (status is not kept in HD), 90 s max.' } },
};
