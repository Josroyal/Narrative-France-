import type { ComponentType } from 'react';
import { Landmark, FlaskConical, HeartPulse, Leaf, TrendingUp, Trophy, Palette, Cpu, type LucideProps } from 'lucide-react';

/**
 * The Observatory's categories. Politics holds the stories we have traced (they come from the
 * collector's exports, not from here). The other categories carry sample topics so the browsing
 * reads as it will once their stories are collected: they are shown, labelled as samples, and do
 * not open anything. Replace `topics` with real data as each category is collected.
 */
/** `title` is the French headline as it circulated; `en` its English rendering */
export type SampleTopic = { title: string; en: string; date: string; route: string };
export type Category = { id: string; name: string; Icon: ComponentType<LucideProps>; live: boolean; topics: SampleTopic[] };

export const CATEGORIES: Category[] = [
  { id: 'politics', name: 'Politics', Icon: Landmark, live: true, topics: [] },
  {
    id: 'economy',
    name: 'Economy',
    Icon: TrendingUp,
    live: false,
    topics: [
      { title: 'Le Livret A bientôt taxé à 30 %', en: 'Livret A savings soon taxed at 30%', date: '12 Nov 2026', route: 'Telegram → X' },
      { title: 'Électricité : la hausse de 40 % au 1er février', en: 'Electricity: the 40% rise on 1 February', date: '4 Nov 2026', route: 'Facebook → X' },
      { title: 'Retraites : départ à 67 ans voté en douce', en: 'Pensions: retirement at 67 passed quietly', date: '27 Oct 2026', route: 'X → Press' },
      { title: 'La fin des paiements en espèces en 2027', en: 'The end of cash payments in 2027', date: '19 Oct 2026', route: 'TikTok → X' },
      { title: 'Fermeture de 900 bureaux de poste', en: '900 post offices to close', date: '8 Oct 2026', route: 'X → Press' },
    ],
  },
  {
    id: 'health',
    name: 'Health',
    Icon: HeartPulse,
    live: false,
    topics: [
      { title: 'Eau du robinet contaminée à Lyon', en: 'Contaminated tap water in Lyon', date: '15 Nov 2026', route: 'Telegram → X' },
      { title: 'Rupture d’amoxicilline tout l’hiver', en: 'Amoxicillin shortage all winter', date: '6 Nov 2026', route: 'X → Press' },
      { title: 'Vaccins ARN et fertilité : une étude détournée', en: 'mRNA vaccines and fertility: a twisted study', date: '30 Oct 2026', route: 'Telegram → X' },
      { title: 'Antennes 5G et maux de tête', en: '5G masts and headaches', date: '21 Oct 2026', route: 'Facebook → X' },
      { title: 'Lait cru : une alerte de 2024 ressortie', en: 'Raw milk: a 2024 alert recirculated', date: '10 Oct 2026', route: 'X → Press' },
    ],
  },
  {
    id: 'science',
    name: 'Science',
    Icon: FlaskConical,
    live: false,
    topics: [
      { title: 'L’astéroïde qui frôlera la Terre en 2029', en: 'The asteroid that will graze Earth in 2029', date: '13 Nov 2026', route: 'X → Press' },
      { title: 'Une IA aurait réussi le bac de philo', en: 'An AI said to have passed the philosophy baccalauréat', date: '2 Nov 2026', route: 'TikTok → X' },
      { title: 'L’éclipse qui couperait les réseaux mobiles', en: 'The eclipse that would cut mobile networks', date: '24 Oct 2026', route: 'Telegram → X' },
      { title: 'Un glacier alpin disparu en un été', en: 'An Alpine glacier gone in one summer', date: '12 Oct 2026', route: 'X → Press' },
    ],
  },
  {
    id: 'climate',
    name: 'Climate',
    Icon: Leaf,
    live: false,
    topics: [
      { title: 'Pluie artificielle au-dessus de Marseille', en: 'Artificial rain over Marseille', date: '14 Nov 2026', route: 'Telegram → X' },
      { title: 'Les éoliennes en mer et les baleines échouées', en: 'Offshore wind farms and stranded whales', date: '5 Nov 2026', route: 'Facebook → X' },
      { title: 'L’été 2003 « plus chaud que 2026 »', en: 'Summer 2003 "hotter than 2026"', date: '28 Oct 2026', route: 'X → Press' },
      { title: 'Interdiction des chaudières au gaz dès 2027', en: 'Gas boilers banned from 2027', date: '16 Oct 2026', route: 'X → Press' },
    ],
  },
  {
    id: 'tech',
    name: 'Tech',
    Icon: Cpu,
    live: false,
    topics: [
      { title: 'WhatsApp payant à partir de janvier', en: 'WhatsApp to charge from January', date: '11 Nov 2026', route: 'Facebook → X' },
      { title: 'La panne mondiale due à une cyberattaque', en: 'The global outage blamed on a cyberattack', date: '3 Nov 2026', route: 'Telegram → X' },
      { title: 'Votre téléphone écoute vos conversations', en: 'Your phone is listening to your conversations', date: '22 Oct 2026', route: 'TikTok → X' },
      { title: 'La fin annoncée des cartes Vitale', en: 'The announced end of Vitale health cards', date: '9 Oct 2026', route: 'X → Press' },
    ],
  },
  {
    id: 'sport',
    name: 'Sport',
    Icon: Trophy,
    live: false,
    topics: [
      { title: 'Le Tour de France privé des Alpes', en: 'The Tour de France without the Alps', date: '10 Nov 2026', route: 'X → Press' },
      { title: 'La Seine de nouveau fermée aux nageurs', en: 'The Seine closed to swimmers again', date: '1 Nov 2026', route: 'Telegram → X' },
      { title: 'Un transfert record annoncé au PSG', en: 'A record transfer announced at PSG', date: '20 Oct 2026', route: 'X → Press' },
      { title: 'La Coupe du monde 2030 retirée au Maroc', en: 'The 2030 World Cup taken from Morocco', date: '7 Oct 2026', route: 'Facebook → X' },
    ],
  },
  {
    id: 'culture',
    name: 'Art & culture',
    Icon: Palette,
    live: false,
    topics: [
      { title: 'La Joconde prêtée à un collectionneur privé', en: 'The Mona Lisa lent to a private collector', date: '9 Nov 2026', route: 'TikTok → X' },
      { title: 'Notre-Dame : une flèche « en résine »', en: 'Notre-Dame: a spire "made of resin"', date: '31 Oct 2026', route: 'Facebook → X' },
      { title: 'Le Louvre fermé jusqu’en 2028', en: 'The Louvre closed until 2028', date: '18 Oct 2026', route: 'X → Press' },
      { title: 'Le Festival de Cannes boycotté', en: 'The Cannes Film Festival boycotted', date: '5 Oct 2026', route: 'X → Press' },
    ],
  },
];
