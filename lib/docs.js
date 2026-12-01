/* Documents people sign online.
   The legal text lives in public/docs/<id>.html (converted from the ranch's
   Word files, wording unchanged); the original is offered as <id>.pdf.
   `sections` mirror the blanks in each Word file, so the online form asks for the
   same information the paper version does. */

const STATES_HINT = 'NV';

const person = (title, { address = true } = {}) => ({
  id: 'person', title,
  fields: [
    { key: 'name', label: 'Full legal name', type: 'text', required: true },
    { key: 'email', label: 'Email', type: 'email', required: true, w: 'half' },
    { key: 'cell', label: 'Cell phone', type: 'tel', required: true, w: 'half' },
    ...(address ? [
      { key: 'homePhone', label: 'Home or work phone', type: 'tel', w: 'half' },
      { key: 'street', label: 'Street address', type: 'text', required: true, w: 'half' },
      { key: 'city', label: 'City', type: 'text', required: true, w: 'third' },
      { key: 'state', label: 'State', type: 'text', required: true, w: 'third', placeholder: STATES_HINT },
      { key: 'zip', label: 'ZIP', type: 'text', required: true, w: 'third' },
    ] : []),
  ],
});

const emergency = {
  id: 'emergency', title: 'Emergency contacts',
  fields: [
    { key: 'em1Name', label: 'Contact 1, name', type: 'text', required: true, w: 'third' },
    { key: 'em1Relationship', label: 'Relationship', type: 'text', required: true, w: 'third' },
    { key: 'em1Phone', label: 'Phone', type: 'tel', required: true, w: 'third' },
    { key: 'em2Name', label: 'Contact 2, name', type: 'text', w: 'third' },
    { key: 'em2Relationship', label: 'Relationship', type: 'text', w: 'third' },
    { key: 'em2Phone', label: 'Phone', type: 'tel', w: 'third' },
  ],
};

const medical = {
  id: 'medical', title: 'Medical contacts', optional: true,
  fields: [
    { key: 'doctorName', label: 'Doctor', type: 'text', w: 'half' },
    { key: 'doctorPhone', label: 'Doctor’s phone', type: 'tel', w: 'half' },
    { key: 'dentistName', label: 'Dentist', type: 'text', w: 'half' },
    { key: 'dentistPhone', label: 'Dentist’s phone', type: 'tel', w: 'half' },
  ],
};

// Form W-9 inside the employee packet (ranch hands are independent contractors: the ranch files their 1099).
// The number is checked and encrypted on the server (lib/secret.js); only the office's copy shows all of it.
const W9_CLASSES = ['Individual/sole proprietor or single-member LLC', 'C Corporation', 'S Corporation', 'Partnership', 'Trust/estate', 'Limited liability company', 'Other'];
const w9 = {
  id: 'w9', title: 'Form W-9 (for your 1099)',
  note: 'The ranch files a 1099 with this. Your number is encrypted, and only the office (Randy and Jenna) can see all of it.',
  fields: [
    { key: 'w9Name', label: 'Name (as shown on your income tax return)', type: 'text', required: true },
    { key: 'w9Business', label: 'Business name, if different', type: 'text' },
    { key: 'w9Class', label: 'Federal tax classification', type: 'choice', options: W9_CLASSES, required: true },
    { key: 'w9Llc', label: 'LLC tax classification (C, S or P)', type: 'text', w: 'half', max: 1, showIf: ['w9Class', 'Limited liability company'] },
    { key: 'w9Other', label: 'Other (describe)', type: 'text', showIf: ['w9Class', 'Other'] },
    { key: 'w9TinType', label: 'Taxpayer identification number', type: 'choice', options: ['Social Security number', 'Employer identification number'], required: true },
    { key: 'w9Tin', label: 'The number (9 digits)', type: 'tin', required: true, w: 'half', placeholder: '123-45-6789' },
    { key: 'w9Backup', label: 'Has the IRS told you that you’re currently subject to backup withholding?', type: 'choice', options: ['No', 'Yes'], required: true },
  ],
};
// How a W-9 number reads: 123-45-6789 (SSN) or 12-3456789 (EIN); masked keeps the last 4
const tinText = (digits, type, masked) => {
  const d = String(digits || '').replace(/\D/g, '');
  if (d.length !== 9) return '';
  if (masked) return /^Employer/.test(type || '') ? `XX-XXX${d.slice(5)}` : `XXX-XX-${d.slice(5)}`;
  return /^Employer/.test(type || '') ? `${d.slice(0, 2)}-${d.slice(2)}` : `${d.slice(0, 3)}-${d.slice(3, 5)}-${d.slice(5)}`;
};

// The photo and video permission at the end of the riding forms
const photoSection = (whose) => ({
  id: 'photo', title: 'Photos and video',
  fields: [{ key: 'photo', label: `May Winning Ranch use ${whose} in its promotional or educational materials? This doesn’t affect participation.`, type: 'choice', options: ['I consent', 'I do not consent'], required: true }],
});

// The "Instructor & insurance information" block of the riding forms. The office fills it in once
// (dashboard → Waivers); each signature keeps a copy of it as it was that day.
const INSTRUCTOR_FIELDS = [
  { key: 'iName', label: 'Instructor name' },
  { key: 'iBusiness', label: 'Business name (if any)' },
  { key: 'iPhone', label: 'Instructor phone' },
  { key: 'iEmail', label: 'Instructor email' },
  { key: 'iCarrier', label: 'Insurance carrier' },
  { key: 'iPolicy', label: 'Policy no.' },
  { key: 'iPeriod', label: 'Policy period' },
  { key: 'iLimits', label: 'Coverage limits' },
  { key: 'iConfirmed', label: 'Equine professional liability coverage confirmed', options: ['Yes', 'No'] },
];
const INSTRUCTOR_DEFAULTS = { iName: 'Shelby Graham' };

// Winning Ranch's short-term boarding contract (Word file "Event & Overnight Equine Boarding Agreement", Nov 30 2026):
// the agreement, the Horse Intake & Care Sheet (one per horse; horse 2 and on are listed after the text) and the
// arena use waiver, whose minor part opens only when they say children under 18 take part (Randy).
// Dec 1 (Randy and Jenna): charged per day, not per night; the office fills in the stay and the charges first
// (app → "Event / overnight boarding", or the dashboard) and sends the link, so a client can't change the price:
//   ranch: 'lock' → the office's value when it filled one in (read-only for the client), else the client fills it
//   ranch: 'only' → only ever the office's value
// The ranch representative's lines are filled in when the office countersigns (dashboard → Waivers).
const STAY_TYPES = ['Event boarding', 'Overnight boarding', 'Other short-term stay'];
const RATE_BASIS = ['per night', 'per horse, per night', 'flat event/stay fee', 'other']; // the first version's boxes (Nov 30 copies)
const BALANCE_DUE = ['before arrival', 'at check-in', 'by a set date'];
const SURGERY = [
  'Owner authorizes the attending veterinarian to recommend and proceed with surgery if medically indicated and Owner cannot be reached.',
  'Owner does not authorize surgery without direct approval.',
  'Horse is not a surgical candidate.',
];
const ACTIVITIES = ['Riding', 'Ground handling', 'Spectating', 'Other'];
const MAX_HORSES = 10, MAX_MINORS = 6, FEE_LINES = 10;
const upTo = (n, max) => Array.from({ length: max - n + 1 }, (_, i) => String(n + i));
// The charges the office picks from (it can type anything else)
const FEE_ITEMS = ['Boarding, per horse per day', 'Trailer parking, per day', 'RV parking, per day', 'Dry camping, per day', 'RV hookup, per day', 'Shavings, per bag', 'Hay, per bale'];
const FEE_KEYS = Array.from({ length: FEE_LINES }, (_, i) => [`fee${i + 1}Item`, `fee${i + 1}Qty`, `fee${i + 1}Price`]).flat();
const money = (v) => { const n = parseFloat(String(v == null ? '' : v).replace(/[$,\s]/g, '')); return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null; };
const usd = (n) => '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
// The itemized charges: [{ item, qty, price, total }], their total, and the balance after the deposit
const feeSummary = (f) => {
  const lines = [];
  for (let i = 1; i <= FEE_LINES; i++) {
    const item = String(f[`fee${i}Item`] || '').trim(), qty = money(f[`fee${i}Qty`]), price = money(f[`fee${i}Price`]);
    if (item && qty !== null && price !== null) lines.push({ item, qty, price, total: Math.round(qty * price * 100) / 100 });
  }
  const total = Math.round(lines.reduce((a, l) => a + l.total, 0) * 100) / 100;
  const deposit = money(f.deposit) || 0;
  return { lines, total, deposit, balance: Math.max(0, Math.round((total - deposit) * 100) / 100) };
};
// One Horse Intake & Care Sheet: horse 1 uses horseName, horseDesc…; horse 2 h2Name, h2Desc…
const intakeSheet = (n) => {
  const k = (s) => (n === 1 ? 'horse' : `h${n}`) + s;
  const showIf = n === 1 ? undefined : ['horseCount', upTo(n, MAX_HORSES)];
  const fields = [
    { key: k('Name'), label: 'Horse registered name / barn name', type: 'text', required: true },
    { key: k('Desc'), label: 'Breed / age / sex / color / markings', type: 'text', required: true },
    { key: k('Marks'), label: 'Microchip / brand / identifying marks', type: 'text' },
    { key: k('Condition'), label: 'Arrival condition / existing injuries or issues', type: 'text', placeholder: 'None' },
    { key: k('Vices'), label: 'Known vices, dangerous propensities, triggers', type: 'text', placeholder: 'None' },
    { key: k('Medical'), label: 'Medical conditions / allergies / medications', type: 'text', placeholder: 'None' },
    { key: k('Vaccines'), label: 'Last vaccines / dates', type: 'text' },
    { key: k('Coggins'), label: 'Coggins and Health Certificate Date (copies provided)', type: 'text' },
    { key: k('Feed'), label: 'Feed / type / quantity / schedule', type: 'textarea', required: true },
    { key: k('Supplements'), label: 'Supplements / medication / written directions', type: 'textarea' },
    { key: k('Care'), label: 'Water / turnout / blanketing / special care', type: 'textarea' },
    { key: k('Notes'), label: 'Additional care instructions / notes', type: 'textarea' },
  ].map((f) => (showIf ? { ...f, showIf } : f));
  return { id: `horse${n}`, title: n === 1 ? 'Horse intake & care sheet' : `Horse ${n} intake & care sheet`, ...(showIf ? { showIf } : {}), fields };
};
// Each child under 18 who takes part: name, date of birth, and their own "I agree to the ranch rules"
const minorFields = (n) => {
  const k = (s) => (n === 1 ? 'minor' : `minor${n}`) + s;
  const showIf = ['minorCount', upTo(n, MAX_MINORS)];
  const who = n === 1 ? 'Child' : `Child ${n}`;
  return [
    { key: k('Name'), label: `${who}: full name`, type: 'text', required: true, w: 'half', showIf },
    { key: k('Dob'), label: `${who}: date of birth`, type: 'date', required: true, w: 'half', showIf },
    { key: k('Ack'), label: `${who} types their name to agree to follow the ranch’s safety rules (if able)`, type: 'text', showIf },
  ];
};
const MINOR_KEYS = Array.from({ length: MAX_MINORS }, (_, i) => (i ? `minor${i + 1}` : 'minor'));
const eventDoc = {
  id: 'event', title: 'Event / Overnight Boarding Agreement - Winning Ranch', group: 'Boarding', minutes: 10, prepared: true,
  who: 'Short stays: boarding a horse for an event or overnight. Includes the arena use waiver.',
  minor: null,
  sections: [
    {
      id: 'person', title: 'Owner',
      fields: [
        { key: 'name', label: 'Full legal name', type: 'text', required: true },
        { key: 'email', label: 'Email', type: 'email', required: true, w: 'half' },
        { key: 'cell', label: 'Mobile phone', type: 'tel', required: true, w: 'half' },
      ],
    },
    {
      id: 'stay', title: 'The stay',
      fields: [
        { key: 'stayType', label: 'Boarding type', type: 'choice', options: STAY_TYPES, required: true, ranch: 'lock' },
        { key: 'reason', label: 'Event / reason for stay', type: 'text', required: true, ranch: 'lock' },
        { key: 'arrivalDate', label: 'Arrival date', type: 'date', required: true, w: 'half', ranch: 'lock' },
        { key: 'departureDate', label: 'Departure date', type: 'date', required: true, w: 'half', ranch: 'lock' },
        { key: 'horseCount', label: 'How many horses?', type: 'count', min: 1, max: MAX_HORSES, required: true, w: 'half', ranch: 'lock' },
      ],
    },
    {
      id: 'fees', title: 'Charges', ranchOnly: true,
      fields: [
        ...FEE_KEYS.map((key) => ({ key, label: key, type: 'text', ranch: 'only' })),
        { key: 'deposit', label: 'Deposit ($)', type: 'text', ranch: 'only' },
        { key: 'depositDue', label: 'Deposit due', type: 'text', ranch: 'only' },
        { key: 'balanceDue', label: 'The balance is due', type: 'choice', options: BALANCE_DUE, ranch: 'only' },
        { key: 'balanceBy', label: 'Due by', type: 'text', ranch: 'only' },
        { key: 'payMethod', label: 'Payment method', type: 'text', ranch: 'only' },
      ],
    },
    ...Array.from({ length: MAX_HORSES }, (_, i) => intakeSheet(i + 1)),
    {
      id: 'contacts', title: 'Contacts for the stay',
      fields: [
        { key: 'vet', label: 'Veterinarian / phone', type: 'text' },
        { key: 'emergencyContact', label: 'Emergency contact / relationship / phone', type: 'text', required: true, placeholder: 'Name, relationship, phone' },
        { key: 'pickup', label: 'Authorized pickup person(s) / phone', type: 'text', required: true },
        { key: 'horseInsurance', label: 'Insurance carrier / policy', type: 'text' },
      ],
    },
    {
      id: 'surgery', title: 'Surgery in a life-threatening emergency',
      fields: [
        { key: 'surgery', label: 'Pick one', type: 'choice', options: SURGERY, required: true },
        { key: 'surgeryInitials', label: 'Owner’s initials', type: 'text', required: true, w: 'third', max: 6 },
      ],
    },
    {
      id: 'arena', title: 'Arena use waiver',
      fields: [
        { key: 'dob', label: 'Your date of birth', type: 'date', required: true, w: 'half' },
        { key: 'arenaDates', label: 'Arena use date(s)', type: 'text', w: 'half', placeholder: 'Same as the stay' },
        { key: 'activity', label: 'Activity', type: 'choice', options: ACTIVITIES, required: true },
        { key: 'activityOther', label: 'Other (describe)', type: 'text', showIf: ['activity', 'Other'] },
        { key: 'hasMinor', label: 'Will children under 18 ride, handle horses or be in the arena?', type: 'choice', options: ['No', 'Yes'], required: true },
        { key: 'minorCount', label: 'How many children?', type: 'count', min: 1, max: MAX_MINORS, required: true, w: 'half', showIf: ['hasMinor', 'Yes'] },
        { key: 'relationship', label: 'Your relationship to them', type: 'text', required: true, w: 'half', placeholder: 'Parent, legal guardian', showIf: ['hasMinor', 'Yes'] },
        ...Array.from({ length: MAX_MINORS }, (_, i) => minorFields(i + 1)).flat(),
      ],
    },
  ],
};

// Dates a person types read the way they would on paper: 04/12/1990
const DATE_KEYS = ['dob', 'arrivalDate', 'departureDate', ...MINOR_KEYS.map((k) => k + 'Dob')];
// Blanks that are check boxes on paper: the chosen one is marked
const CHECKBOXES = { iConfirmed: ['Yes', 'No'], photo: ['I consent', 'I do not consent'], w9Class: W9_CLASSES, w9TinType: ['Social Security number', 'Employer identification number'],
  stayType: STAY_TYPES, rateBasis: RATE_BASIS, balanceDue: BALANCE_DUE, surgery: SURGERY, activity: ACTIVITIES };

const DOCS = [
  {
    id: 'boarding', title: 'Boarding Agreement', group: 'Boarding', minutes: 10,
    who: 'Owners boarding a horse with us, monthly or for an event. Fill out one for each horse.',
    minor: { label: 'The owner is under 18', who: 'owner' },
    sections: [
      person('Owner'),
      {
        id: 'horse', title: 'Horse', fields: [
          { key: 'horseName', label: 'Horse’s name and registration number', type: 'text', required: true },
          { key: 'foaled', label: 'Foaled (year)', type: 'text', w: 'third' },
          { key: 'color', label: 'Color', type: 'text', w: 'third' },
          { key: 'markings', label: 'Markings', type: 'text', w: 'third' },
          { key: 'arrival', label: 'Arrival date', type: 'date', required: true, w: 'half' },
          { key: 'dangerous', label: 'Any dangerous habits? Describe, or leave empty', type: 'textarea' },
        ],
      },
      {
        id: 'health', title: 'Health history', fields: [
          { key: 'colic', label: 'Colic, how often', type: 'text', w: 'half' },
          { key: 'founder', label: 'Founder, when', type: 'text', w: 'half' },
          { key: 'allergies', label: 'Known allergies', type: 'text', w: 'half' },
          { key: 'healthOther', label: 'Other', type: 'text', w: 'half' },
          { key: 'tetanus', label: 'Tetanus toxoid, date', type: 'date', w: 'third' },
          { key: 'vee', label: 'VEE, date', type: 'date', w: 'third' },
          { key: 'encephalo', label: 'Encephalomyelitis (E & W), date', type: 'date', w: 'third' },
          { key: 'worming', label: 'Last worming', type: 'date', w: 'half' },
          { key: 'coggins', label: 'Coggins test, date', type: 'date', required: true, w: 'half' },
        ],
      },
      {
        id: 'feeding', title: 'Feeding and care', fields: [
          { key: 'hay', label: 'Hay type and amount', type: 'text', w: 'half' },
          { key: 'grain', label: 'Grain type(s) and amount', type: 'text', w: 'half' },
          { key: 'pellets', label: 'Pellets, amount', type: 'text', w: 'half' },
          { key: 'feedAllergies', label: 'Feed allergies', type: 'text', w: 'half' },
          { key: 'specialCare', label: 'Special care requirements', type: 'textarea' },
          { key: 'habits', label: 'Habits', type: 'textarea' },
        ],
      },
      {
        id: 'mare', title: 'Mares only', optional: true, collapsed: true, fields: [
          { key: 'foalAtSide', label: 'Foal at side?', type: 'text', w: 'half' },
          { key: 'sireOfFoal', label: 'Sire of foal', type: 'text', w: 'half' },
          { key: 'lastFoaling', label: 'Date of last foaling', type: 'date', w: 'half' },
          { key: 'stallion', label: 'Stallion to which the mare shall be bred', type: 'text', w: 'half' },
        ],
      },
      {
        id: 'contacts', title: 'Contacts for the horse', fields: [
          { key: 'emName', label: 'Emergency contact if we can’t reach you', type: 'text', required: true, w: 'half' },
          { key: 'emPhone', label: 'Their phone', type: 'tel', required: true, w: 'half' },
          { key: 'vetName', label: 'Veterinarian for emergencies', type: 'text', w: 'half' },
          { key: 'vetPhone', label: 'Vet’s phone', type: 'tel', w: 'half' },
          { key: 'insured', label: 'Is the horse insured?', type: 'choice', options: ['Yes', 'No'], required: true },
          { key: 'insCarrier', label: 'Insurance carrier', type: 'text', w: 'half', showIf: ['insured', 'Yes'] },
          { key: 'insPolicy', label: 'Policy number', type: 'text', w: 'half', showIf: ['insured', 'Yes'] },
          { key: 'insAddress', label: 'Carrier’s address', type: 'text', showIf: ['insured', 'Yes'] },
          { key: 'insContact', label: 'Insurance contact for emergencies, with phone', type: 'text', showIf: ['insured', 'Yes'] },
        ],
      },
      {
        id: 'surgical', title: 'Surgery decision', fields: [
          { key: 'surgical', label: 'This horse is or is not considered a surgical candidate in the event of colic or serious illness', type: 'choice', options: ['IS a surgical candidate', 'IS NOT a surgical candidate'], required: true },
          { key: 'surgicalInitials', label: 'Owner’s initials', type: 'text', required: true, w: 'third', max: 6 },
        ],
      },
      { ...emergency, title: 'Your emergency contacts' },
      medical,
    ],
  },
  eventDoc,
  // The riding forms from Nov 2026. The office fills in the instructor and insurance block once (instructor: true);
  // the minor consent is always filled out and signed by a parent or guardian (signedByGuardian).
  {
    id: 'participant', title: 'Adult Participant Waiver - Instructor Shelby', group: 'Riding', minutes: 5, instructor: true,
    who: 'Adults 18 and over taking lessons, riding or handling horses at the ranch.',
    minor: null,
    sections: [
      {
        id: 'person', title: 'Participant',
        fields: [
          { key: 'name', label: 'Full legal name', type: 'text', required: true },
          { key: 'dob', label: 'Date of birth', type: 'date', required: true, w: 'half' },
          { key: 'cell', label: 'Phone', type: 'tel', required: true, w: 'half' },
          { key: 'email', label: 'Email', type: 'email', required: true },
          { key: 'street', label: 'Street address', type: 'text', required: true },
          { key: 'city', label: 'City', type: 'text', required: true, w: 'third' },
          { key: 'state', label: 'State', type: 'text', required: true, w: 'third', placeholder: STATES_HINT },
          { key: 'zip', label: 'ZIP', type: 'text', required: true, w: 'third' },
        ],
      },
      {
        id: 'emergency', title: 'Emergency contact', fields: [
          { key: 'emName', label: 'Name', type: 'text', required: true, w: 'half' },
          { key: 'emPhone', label: 'Phone', type: 'tel', required: true, w: 'half' },
        ],
      },
      photoSection('my image or likeness'),
    ],
  },
  {
    id: 'minor', title: 'Minor Liability Waiver - Instructor Shelby', group: 'Riding', minutes: 5, instructor: true, signedByGuardian: true,
    who: 'For riders under 18. A parent or legal guardian fills it out and signs.',
    minor: null,
    sections: [
      {
        id: 'child', title: 'Minor participant',
        fields: [
          { key: 'name', label: 'Minor’s full name', type: 'text', required: true },
          { key: 'dob', label: 'Date of birth', type: 'date', required: true, w: 'half' },
          { key: 'age', label: 'Age', type: 'text', required: true, w: 'half', max: 3 },
        ],
      },
      {
        id: 'guardian', title: 'Parent or legal guardian',
        fields: [
          { key: 'guardianName', label: 'Parent or guardian’s full legal name', type: 'text', required: true, w: 'half' },
          { key: 'relationship', label: 'Relationship to the minor', type: 'text', required: true, w: 'half' },
          { key: 'email', label: 'Email', type: 'email', required: true, w: 'half' },
          { key: 'cell', label: 'Phone', type: 'tel', required: true, w: 'half' },
          { key: 'street', label: 'Street address', type: 'text', required: true },
          { key: 'city', label: 'City', type: 'text', required: true, w: 'third' },
          { key: 'state', label: 'State', type: 'text', required: true, w: 'third', placeholder: STATES_HINT },
          { key: 'zip', label: 'ZIP', type: 'text', required: true, w: 'third' },
          { key: 'legalAuthority', label: 'Legal authority, if you are not a parent', type: 'text' },
          { key: 'guardian2Name', label: 'Second parent or guardian’s name', type: 'text' },
        ],
      },
      {
        id: 'emergency', title: 'Emergency contact, if different', optional: true, fields: [
          { key: 'emName', label: 'Name', type: 'text', w: 'half' },
          { key: 'emPhone', label: 'Phone', type: 'tel', w: 'half' },
        ],
      },
      photoSection('the minor’s image or likeness'),
    ],
  },
  // Winning Ranch's own minor packet (the ranch's Word file "Minor Lesson Packet", Nov 30 2026), signed by a parent or
  // guardian. Randy: no Social Security numbers and no notary block online, so the medical authorization asks only for
  // the children's names and their health insurance; "FARM NAME" on the template reads Winning Ranch.
  {
    id: 'parent', title: 'Parent Guardian Liability Waiver - Winning Ranch', group: 'Riding', minutes: 8, signedByGuardian: true,
    who: 'For kids under 18 who ride at Winning Ranch. A parent or legal guardian fills it out and signs.',
    minor: null,
    sections: [
      {
        id: 'child', title: 'Child who will ride',
        fields: [
          { key: 'name', label: 'Child’s full name', type: 'text', required: true },
          { key: 'child2Name', label: 'Another child who will ride (optional)', type: 'text', w: 'half' },
          { key: 'child3Name', label: 'And another (optional)', type: 'text', w: 'half' },
        ],
      },
      {
        id: 'guardian', title: 'Parent or legal guardian',
        fields: [
          { key: 'guardianName', label: 'Your full legal name', type: 'text', required: true, w: 'half' },
          { key: 'relationship', label: 'Relationship to the child', type: 'text', required: true, w: 'half' },
          { key: 'email', label: 'Email', type: 'email', required: true, w: 'half' },
          { key: 'cell', label: 'Cell phone', type: 'tel', required: true, w: 'half' },
          { key: 'homePhone', label: 'Home phone', type: 'tel', w: 'half' },
          { key: 'street', label: 'Home address', type: 'text', required: true, w: 'half' },
          { key: 'city', label: 'City', type: 'text', required: true, w: 'third' },
          { key: 'state', label: 'State', type: 'text', required: true, w: 'third', placeholder: STATES_HINT },
          { key: 'zip', label: 'ZIP', type: 'text', required: true, w: 'third' },
        ],
      },
      {
        id: 'insurance', title: 'The child’s health insurance', optional: true,
        fields: [
          { key: 'healthCarrier', label: 'Health insurance carrier', type: 'text', w: 'half' },
          { key: 'healthPlan', label: 'Plan or ID number', type: 'text', w: 'half' },
          { key: 'healthProvider', label: 'Primary healthcare provider', type: 'text' },
        ],
      },
      emergency,
      medical,
    ],
  },
  // The riding forms used until Nov 2026. Kept so their signed copies and old links still work; not offered anymore.
  {
    id: 'lesson', title: 'Adult Lesson Packet - Instructor Shelby', group: 'Riding', step: 1, minutes: 5, retired: true,
    who: 'Anyone riding a boarded horse or taking lessons. Sign this first.',
    minor: { label: 'The rider is under 18', who: 'rider' },
    sections: [person('Rider'), emergency, medical],
  },
  // The same packet when Winning Ranch gives the lesson instead of Shelby: same text (public/docs/lesson.html), its own
  // name, so the dashboard keeps the two apart. `file` = which docs/<file>.html and .pdf it uses.
  {
    id: 'lessonwr', file: 'lesson', title: 'Adult Lesson Packet - Winning Ranch', group: 'Riding', step: 1, minutes: 5, retired: true,
    who: 'Anyone riding a boarded horse or taking lessons. Sign this first.',
    minor: { label: 'The rider is under 18', who: 'rider' },
    sections: [person('Rider'), emergency, medical],
  },
  {
    id: 'liability', title: 'Adult Liability Waiver - Winning Ranch', group: 'Riding', step: 2, minutes: 3, retired: true,
    who: 'Anyone riding a boarded horse or taking lessons. Sign this second.',
    minor: { label: 'The rider is under 18', who: 'rider' },
    sections: [person('Rider', { address: false })],
  },
  {
    id: 'employee', title: 'Employee Packet - Winning Ranch', group: 'Employment', minutes: 5,
    who: 'New members of the ranch team, before the first day.',
    minor: null,
    sections: [person('You'), emergency, medical, w9],
  },
];

const docById = (id) => DOCS.find((d) => d.id === id);
const allFields = (doc) => doc.sections.flatMap((s) => s.fields.map((f) => ({ ...f, section: s.id })));
// A field with showIf: [key, value or list of values] is asked only when that answer was picked
const isShown = (f, values) => !f.showIf || [].concat(f.showIf[1]).includes((values || {})[f.showIf[0]]);

// What the blanks marked <span class="blank" data-fill="key"> are filled with: the form's fields,
// plus the address put together and the signing date. public/js/sign.js does the same while typing.
const fillValues = (fields, signedAt) => {
  const f = fields || {};
  const cityStateZip = [f.city, [f.state, f.zip].filter(Boolean).join(' ')].filter(Boolean).join(', ');
  const boxes = {};
  // Dates a person types (date of birth) read the way they would on paper: 04/12/1990
  for (const k of DATE_KEYS) if (/^\d{4}-\d{2}-\d{2}$/.test(f[k] || '')) { const [y, m, d] = f[k].split('-'); boxes[k] = `${m}/${d}/${y}`; }
  for (const [k, opts] of Object.entries(CHECKBOXES)) if (f[k]) boxes[k] = opts.map((o) => `${o === f[k] ? '☒' : '☐'} ${o}`).join('   ');
  // w9TinShown is put in by the server (the full number for the office, the last 4 for anyone else)
  const backup = f.w9Backup === 'Yes' ? 'Item 2 is crossed out: the IRS has notified me that I am currently subject to backup withholding.' : f.w9Backup === 'No' ? 'Item 2 applies (not subject to backup withholding).' : '';
  const date = signedAt ? new Date(signedAt).toLocaleDateString('en-US', { timeZone: 'America/Los_Angeles', month: 'long', day: 'numeric', year: 'numeric' }) : '';
  const llc = f.w9Class === 'Limited liability company' && f.w9Llc ? `Tax classification: ${String(f.w9Llc).toUpperCase()}` : f.w9Class === 'Other' && f.w9Other ? `Other: ${f.w9Other}` : '';
  return {
    ...f, ...boxes, cityStateZip, w9BackupText: backup, w9ClassDetail: llc,
    fullAddress: [f.street, cityStateZip].filter(Boolean).join(', '),
    childrenNames: [f.name, f.child2Name, f.child3Name].filter(Boolean).join(', '),
    ...eventFills(f, boxes, date),
    date,
  };
};
// The combined blanks of the event boarding agreement (public/js/sign.js shows the same while typing)
function eventFills(f, boxes, date) {
  const d = (k) => boxes[k] || f[k] || '';
  const when = (a, b) => [d(a), f[b]].filter(Boolean).join(', '); // arrival time: first version only
  const minor = f.hasMinor === 'Yes';
  const kids = minor ? MINOR_KEYS.filter((k) => f[k + 'Name']) : [];
  const fee = feeSummary(f);
  const anyFee = fee.lines.length > 0;
  return {
    arrivalWhen: when('arrivalDate', 'arrivalTime'), departureWhen: when('departureDate', 'departureTime'),
    horseNames: [f.horseName, ...upTo(2, MAX_HORSES).map((n) => f[`h${n}Name`])].filter(Boolean).join(', '),
    arenaDates: f.arenaDates || (f.arrivalDate && f.departureDate ? `${d('arrivalDate')} to ${d('departureDate')}` : ''),
    minorNames: minor ? kids.map((k) => f[k + 'Name']).join('; ') : f.hasMinor === 'No' ? 'Not applicable: no participant under 18' : '',
    minorDobs: kids.map((k) => d(k + 'Dob')).filter(Boolean).join('; '),
    minorAcks: kids.map((k) => f[k + 'Ack']).filter(Boolean).join('; '),
    minorGuardian: minor ? f.name : '', minorGuardianPhone: minor ? f.cell : '',
    minorDate: minor ? date : '', minorAckDate: kids.some((k) => f[k + 'Ack']) ? date : '',
    feeTotal: anyFee ? usd(fee.total).slice(1) : '', balance: anyFee ? usd(fee.balance).slice(1) : '',
    feeLinesText: fee.lines.map((l) => `${l.item}: ${l.qty} × ${usd(l.price)} = ${usd(l.total)}`).join('\n'),
  };
}
// The form fields each combined blank stands for
const FILL_PARTS = { fullAddress: ['street', 'city', 'state', 'zip'], cityStateZip: ['city', 'state', 'zip'], childrenNames: ['name', 'child2Name', 'child3Name'],
  arrivalWhen: ['arrivalDate', 'arrivalTime'], departureWhen: ['departureDate', 'departureTime'], horseNames: ['horseName'],
  minorNames: MINOR_KEYS.map((k) => k + 'Name'), minorDobs: MINOR_KEYS.map((k) => k + 'Dob'), minorAcks: MINOR_KEYS.map((k) => k + 'Ack'),
  arenaDates: ['arenaDates'], feeTable: FEE_KEYS, feeTotal: FEE_KEYS, balance: FEE_KEYS };

module.exports = { DOCS, docById, allFields, isShown, fillValues, eventFills, feeSummary, money, usd, FEE_ITEMS, FEE_LINES, FILL_PARTS, CHECKBOXES, INSTRUCTOR_FIELDS, INSTRUCTOR_DEFAULTS, tinText };
