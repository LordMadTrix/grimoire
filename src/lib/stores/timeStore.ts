import { writable } from 'svelte/store';

export interface ImperialDate {
  year: number;
  month: number; // 1 to 12
  day: number; // 1 to 33
  hour: number; // 0 to 23
  minute: number; // 0 to 59
}

const INITIAL_DATE: ImperialDate = {
  year: 2522,
  month: 1, // Nachexen
  day: 1,
  hour: 8,
  minute: 0
};

export const timeStore = writable<ImperialDate>(INITIAL_DATE);

export const IMPERIAL_MONTHS = [
  { name: 'Nachexen', days: 32 },
  { name: 'Jahrdrung', days: 33 },
  { name: 'Pflugzeit', days: 33 },
  { name: 'Sigmarzeit', days: 33 },
  { name: 'Sommerzeit', days: 33 },
  { name: 'Vorgeheim', days: 33 },
  { name: 'Nachgeheim', days: 32 },
  { name: 'Erntezeit', days: 33 },
  { name: 'Brauzeit', days: 33 },
  { name: 'Kaldezeit', days: 33 },
  { name: 'Ulriczeit', days: 33 },
  { name: 'Vorhexen', days: 33 }
];

export function advanceTime(hours: number, minutes: number = 0) {
  timeStore.update(d => {
    // Total entier de minutes : les entrées fractionnaires sont arrondies,
    // jamais d'heure ni de minute fractionnaire dans la date produite.
    const deltaMinutes = Math.round(hours * 60 + minutes);

    // Minutes absolues dans la journée de départ, puis modulo toujours
    // positif : reculer le temps emprunte correctement jours et heures.
    const absoluteMin = d.hour * 60 + d.minute + deltaMinutes;
    const daysToAdd = Math.floor(absoluteMin / 1440);
    const dayMin = absoluteMin - daysToAdd * 1440; // 0..1439
    const newHour = Math.floor(dayMin / 60);
    const newMin = dayMin % 60;

    let newDay = d.day + daysToAdd;
    let newMonth = d.month;
    let newYear = d.year;

    // Débordement positif : passer au mois / à l'année suivante.
    while (newDay > IMPERIAL_MONTHS[newMonth - 1].days) {
      newDay -= IMPERIAL_MONTHS[newMonth - 1].days;
      newMonth++;
      if (newMonth > 12) {
        newMonth = 1;
        newYear++;
      }
    }

    // Débordement négatif : emprunter les jours du mois précédent.
    while (newDay < 1) {
      newMonth--;
      if (newMonth < 1) {
        newMonth = 12;
        newYear--;
      }
      newDay += IMPERIAL_MONTHS[newMonth - 1].days;
    }

    return {
      year: newYear,
      month: newMonth,
      day: newDay,
      hour: newHour,
      minute: newMin
    };
  });
}

export function formatImperialDate(d: ImperialDate): string {
  const monthName = IMPERIAL_MONTHS[d.month - 1].name;
  return `${d.day} ${monthName} ${d.year} - ${d.hour.toString().padStart(2, '0')}:${d.minute.toString().padStart(2, '0')}`;
}
