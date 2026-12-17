/**
 * Singapore public holidays, shown on the Student, Teacher and Admin Calendars
 * (owner, 17 Dec 2026). Source: Ministry of Manpower, mom.gov.sg/employment-practices/public-holidays
 * (2026) and its press release "Public holidays for 2027" (18 Jun 2026). A holiday on a
 * Sunday gives the Monday after it, listed as "(in lieu)". MOM gazettes each year in
 * about June: add the next year here then. Pure data, safe in client components.
 */
export const PUBLIC_HOLIDAYS: Record<string, string> = {
  "2026-01-01": "New Year's Day",
  "2026-02-17": "Chinese New Year",
  "2026-02-18": "Chinese New Year",
  "2026-03-21": "Hari Raya Puasa",
  "2026-04-03": "Good Friday",
  "2026-05-01": "Labour Day",
  "2026-05-27": "Hari Raya Haji",
  "2026-05-31": "Vesak Day",
  "2026-06-01": "Vesak Day (in lieu)",
  "2026-08-09": "National Day",
  "2026-08-10": "National Day (in lieu)",
  "2026-11-08": "Deepavali",
  "2026-11-09": "Deepavali (in lieu)",
  "2026-12-25": "Christmas Day",

  "2027-01-01": "New Year's Day",
  "2027-02-06": "Chinese New Year",
  "2027-02-07": "Chinese New Year",
  "2027-02-08": "Chinese New Year (in lieu)",
  "2027-03-10": "Hari Raya Puasa",
  "2027-03-26": "Good Friday",
  "2027-05-01": "Labour Day",
  "2027-05-17": "Hari Raya Haji",
  "2027-05-20": "Vesak Day",
  "2027-08-09": "National Day",
  "2027-10-28": "Deepavali",
  "2027-12-25": "Christmas Day",
};

/** The public holiday on a YYYY-MM-DD date, or undefined. */
export const publicHoliday = (date: string): string | undefined => PUBLIC_HOLIDAYS[date];
