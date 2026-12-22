// Copy for the occasion landing pages and the guides. No React imports: the node tests load this file directly.
import type { OccasionKey } from './routes.ts';

export type Sample = { label: string; lines: string[] };
export type Faq = { q: string; a: string };

export const OCCASION_COPY: Record<OccasionKey, {
  kicker: string; h1: string; lead: string; features: string[]; wordingTitle: string; samples: Sample[]; faqs: Faq[]; guide?: string;
}> = {
  wedding: {
    kicker: 'Wedding invitations',
    h1: 'Digital wedding invitations your guests can RSVP to',
    lead: 'Pick a design, add your names, date, venue and entourage, and share one link with every guest on Messenger, Viber or email. Guests reply on the page and you see every RSVP.',
    features: ['RSVP with guest count and a deadline', 'Principal and secondary sponsors, and the full entourage', 'Ceremony and reception times with a map to each', 'Dress code, gift note and a photo gallery'],
    wordingTitle: 'Wording you can use',
    samples: [
      { label: 'Classic (English)', lines: ['Together with our families,', 'we joyfully invite you to celebrate our wedding', 'Saturday, the fourteenth of March', 'Please let us know if you can join us by February 14.'] },
      { label: 'Tagalog', lines: ['Kasama ang aming mga magulang,', 'buong puso namin kayong inaanyayahan sa aming pag-iisang dibdib.', 'Mangyaring ipaalam sa amin kung kayo ay makakadalo bago ang ika-14 ng Pebrero.'] },
    ],
    faqs: [
      { q: 'Can I list our principal sponsors and entourage?', a: 'Yes. Add each group, such as principal sponsors, secondary sponsors, bridesmaids and groomsmen, and their names appear on your invitation.' },
      { q: 'Can I change the details after I send the link?', a: 'Yes. Your private manage link lets you edit the invitation, and guests see the change the next time they open it.' },
      { q: 'Do my guests need an app?', a: 'No. The invitation opens in any phone browser from Messenger, Viber, email or a text message.' },
    ],
    guide: 'wedding-invitation-wording',
  },
  debut: {
    kicker: 'Debut invitations',
    h1: 'Digital debut invitations for an unforgettable 18th',
    lead: 'Celebrate her debut with an invitation that lists the 18 roses, 18 candles and 18 treasures, shows the program and venue, and collects RSVPs from every guest.',
    features: ['18 roses, 18 candles and 18 treasures lists', 'Cotillion and program schedule', 'RSVP with guest count and a deadline', 'Dress code, map and a photo gallery'],
    wordingTitle: 'Wording you can use',
    samples: [
      { label: 'Classic (English)', lines: ['You are cordially invited', 'to celebrate the eighteenth birthday of', 'Maria Isabel Santos', 'Saturday, the sixth of June, at six in the evening'] },
      { label: 'Tagalog', lines: ['Buong galak namin kayong inaanyayahan', 'sa ikalabing-walong kaarawan ni', 'Maria Isabel Santos'] },
    ],
    faqs: [
      { q: 'Can I list the 18 roses and 18 candles?', a: 'Yes. Add each list of names and they appear in their own section, with the 18 treasures and the cotillion if you have them.' },
      { q: 'Can I show the program?', a: 'Yes. Add each part of the night with its time, from the entrance to the last dance.' },
      { q: 'Do my guests need an app?', a: 'No. The invitation opens in any phone browser from Messenger, Viber, email or a text message.' },
    ],
    guide: 'debut-invitation-wording',
  },
  birthday: {
    kicker: 'Birthday invitations',
    h1: 'Digital birthday invitations for every age',
    lead: 'From a first birthday to a 60th, add the celebrant, the theme and the venue, then share one link. Guests RSVP on the page, so you know how many to expect.',
    features: ['Celebrant name, age and theme', 'RSVP with guest count and a deadline', 'Program schedule with a map to the venue', 'Dress code, gift note and a photo gallery'],
    wordingTitle: 'Wording you can use',
    samples: [
      { label: "Kid's party", lines: ['Join us for a party!', 'Lucas is turning 1', 'Sunday, the ninth of August, at two in the afternoon', 'Come in your favourite superhero costume.'] },
      { label: 'Milestone birthday', lines: ['Please join us in celebrating', "Lola Carmen's 80th birthday", 'Your presence is the only gift we ask for.'] },
    ],
    faqs: [
      { q: 'Can I add a party theme?', a: 'Yes. Add the theme and the dress code, and they show on the invitation.' },
      { q: 'Can I change the details after I send the link?', a: 'Yes. Your private manage link lets you edit the invitation, and guests see the change the next time they open it.' },
      { q: 'Do my guests need an app?', a: 'No. The invitation opens in any phone browser from Messenger, Viber, email or a text message.' },
    ],
  },
};

export type GuideSection = { h: string; p?: string[]; list?: string[]; samples?: Sample[] };

export const GUIDE_BODIES: Record<string, { h1: string; intro: string; sections: GuideSection[] }> = {
  'debut-invitation-wording': {
    h1: 'Debut invitation wording: samples for your 18th',
    intro: 'A debut invitation does more than announce a party. It tells guests who is part of the 18 roses, 18 candles and 18 treasures, what to wear, and when to reply. Here is how to word each part, with samples in English and Tagalog you can copy.',
    sections: [
      {
        h: 'The opening line',
        p: ['Start with who is inviting and whose debut it is. Formal debuts usually name the parents as hosts; modern ones speak in the debutante\'s own voice.'],
        samples: [
          { label: 'Formal, from the parents', lines: ['Mr. and Mrs. Roberto Santos', 'request the pleasure of your company', 'at the eighteenth birthday celebration of their daughter', 'Maria Isabel'] },
          { label: "In the debutante's voice", lines: ["I'm turning 18, and I'd love for you to be there.", 'Join me for a night of dancing, food and friends.'] },
          { label: 'Tagalog', lines: ['Buong galak namin kayong inaanyayahan', 'sa ikalabing-walong kaarawan ng aming anak na si', 'Maria Isabel'] },
        ],
      },
      {
        h: 'Date, time and venue',
        p: ['Write the date in full, give the start time, and name the venue the way guests will search for it on a map. If there is a separate program start, say so, so the 18 roses arrive before their dance.'],
        samples: [{ label: 'Sample', lines: ['Saturday, the sixth of June, 2027', 'Six o\'clock in the evening', 'The Garden Pavilion, Tagaytay City'] }],
      },
      {
        h: 'The 18 roses, 18 candles and 18 treasures',
        p: ['These lists are an honour, so name each person in full. The 18 roses are usually the men who dance with the debutante, often starting with her father; the 18 candles are the women who give a wish; the 18 treasures each give a meaningful gift. Some debutantes add 18 bills or 18 shots: list them the same way.'],
        list: ['Put the father first among the roses and the mother first among the candles if they take part.', 'Use the names people are known by, such as "Tito Ben Cruz", so guests recognise them.', 'Tell each person before the invitation goes out, so nobody learns it from the list.'],
      },
      {
        h: 'Dress code',
        p: ['Be specific. "Formal" means different things to different guests; name the colours or attire you want.'],
        samples: [
          { label: 'English', lines: ['Dress code: formal, in shades of blush and gold'] },
          { label: 'Tagalog', lines: ['Kasuotan: pormal, kulay rosas at ginto'] },
        ],
      },
      {
        h: 'RSVP',
        p: ['Give a clear deadline about two to three weeks before the event, so you can confirm the count with the venue. With a digital invitation, guests reply on the page itself and you see every answer.'],
        samples: [
          { label: 'English', lines: ['Kindly let us know if you can join us by May 15.'] },
          { label: 'Tagalog', lines: ['Mangyaring ipaalam sa amin kung kayo ay makakadalo bago ang ika-15 ng Mayo.'] },
        ],
      },
      {
        h: 'Gifts',
        p: ['If you prefer cash gifts, say it kindly and briefly. Many families simply say that the guest\'s presence is the gift.'],
        samples: [{ label: 'Sample', lines: ['Your presence is the best gift. If you wish to give something, a monetary gift would be appreciated.'] }],
      },
    ],
  },
  'wedding-invitation-wording': {
    h1: 'Wedding invitation wording in English and Tagalog',
    intro: 'A Filipino wedding invitation names more people than most: the parents, the principal sponsors and the whole entourage. Here is how to word each part, with English and Tagalog samples you can copy.',
    sections: [
      {
        h: 'The opening line',
        p: ['Most Filipino invitations open by honouring the parents. Choose the form that matches who is hosting.'],
        samples: [
          { label: 'With both families', lines: ['Together with our families,', 'we joyfully invite you to the celebration of our marriage'] },
          { label: 'Hosted by the parents', lines: ['Mr. and Mrs. Jose Reyes', 'and Mr. and Mrs. Antonio Cruz', 'request the honour of your presence at the marriage of their children'] },
          { label: 'Tagalog', lines: ['Kasama ang aming mga magulang,', 'buong puso namin kayong inaanyayahan sa aming pag-iisang dibdib.'] },
        ],
      },
      {
        h: 'Ceremony and reception',
        p: ['Give the church and the reception venue their own lines with their own times, so guests know where to go after the ceremony.'],
        samples: [{ label: 'Sample', lines: ['Ceremony: two o\'clock in the afternoon, San Agustin Church, Intramuros', 'Reception: to follow at the Manila Hotel'] }],
      },
      {
        h: 'Principal and secondary sponsors',
        p: ['List principal sponsors as pairs, usually "Mr. and Mrs." or each name in full. Secondary sponsors are listed by role: candle, veil and cord.'],
        list: ['Principal sponsors: Mr. and Mrs. Eduardo Lim; Hon. Ramon Garcia and Mrs. Teresa Garcia', 'Candle: Mark and Anna Torres', 'Veil: Paolo and Bea Santos', 'Cord: Rico and Joy Dela Cruz'],
      },
      {
        h: 'Dress code',
        p: ['Name the attire and, if you have one, the colour palette. "Filipiniana" or "Barong and formal" tells guests exactly what to wear.'],
        samples: [
          { label: 'English', lines: ['Dress code: Filipiniana or formal, in earth tones'] },
          { label: 'Tagalog', lines: ['Kasuotan: Filipiniana o pormal, kulay lupa'] },
        ],
      },
      {
        h: 'Gifts',
        p: ['A short line is enough. Many couples prefer cash gifts for their new home.'],
        samples: [
          { label: 'English', lines: ['Your presence is our greatest gift. Should you wish to give, a monetary gift for our new home would be appreciated.'] },
          { label: 'Tagalog', lines: ['Ang inyong pagdalo ang pinakamagandang regalo para sa amin.'] },
        ],
      },
      {
        h: 'RSVP',
        p: ['Ask for replies about a month before the wedding, since caterers need a final count. If seats are reserved, say how many each guest has.'],
        samples: [
          { label: 'English', lines: ['We have reserved two seats in your honour. Kindly reply by February 14.'] },
          { label: 'Tagalog', lines: ['Mangyaring ipaalam sa amin kung kayo ay makakadalo bago ang ika-14 ng Pebrero.'] },
        ],
      },
    ],
  },
};
